'use strict';

let activeRecording = null;

function stopTracks(session) {
  if (!session) return;
  if (session.stream) session.stream.getTracks().forEach((track) => track.stop());
  if (session.audioContext) session.audioContext.close().catch(() => {});
}

function downloadBlob(blob, extension) {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = `viewcascade-${new Date().toISOString().replace(/[:.]/g, '-')}.${extension}`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
}

async function findSupportedConfig(EncoderClass, candidates, label) {
  if (!EncoderClass || typeof EncoderClass.isConfigSupported !== 'function') {
    throw new Error(`${label} encoding is unavailable in this Chrome version.`);
  }
  for (const candidate of candidates) {
    try {
      const result = await EncoderClass.isConfigSupported(candidate);
      if (result.supported) return result.config;
    } catch { /* Try the next locally supported codec configuration. */ }
  }
  throw new Error(`${label} encoding is not supported on this device.`);
}

function createProcessor(track) {
  if (typeof MediaStreamTrackProcessor !== 'function') {
    throw new Error('WebCodecs track processing is unavailable in this Chrome version.');
  }
  return new MediaStreamTrackProcessor({ track });
}

async function waitForEncoderCapacity(encoder) {
  while (encoder.encodeQueueSize > 8) await new Promise((resolve) => setTimeout(resolve, 8));
}

async function pumpVideo(session, track, encoder, frameRate) {
  const reader = createProcessor(track).readable.getReader();
  session.readers.push(reader);
  let frameNumber = 0;
  try {
    while (!session.stopping) {
      const { done, value } = await reader.read();
      if (done) break;
      try {
        encoder.encode(value, { keyFrame: frameNumber % Math.max(1, Math.round(frameRate * 4)) === 0 });
        frameNumber += 1;
        await waitForEncoderCapacity(encoder);
      } finally {
        value.close();
      }
    }
  } catch (error) {
    if (!session.stopping) session.failure = error;
  }
}

async function pumpAudio(session, track, encoder) {
  const reader = createProcessor(track).readable.getReader();
  session.readers.push(reader);
  try {
    while (!session.stopping) {
      const { done, value } = await reader.read();
      if (done) break;
      try {
        encoder.encode(value);
        await waitForEncoderCapacity(encoder);
      } finally {
        value.close();
      }
    }
  } catch (error) {
    if (!session.stopping) session.failure = error;
  }
}

async function startNativeWebm(session) {
  const chunks = [];
  const mimeType = ViewCascadeCore.chooseRecordingMimeType((type) => MediaRecorder.isTypeSupported(type));
  const recorder = new MediaRecorder(session.stream, mimeType ? { mimeType } : undefined);
  recorder.addEventListener('dataavailable', (event) => {
    if (event.data && event.data.size) chunks.push(event.data);
  });
  recorder.start(1000);
  session.recorder = recorder;
  session.chunks = chunks;
  session.audioIncluded = session.stream.getAudioTracks().length > 0;
  return { ok: true, format: session.format, mimeType: recorder.mimeType || 'video/webm', audioIncluded: session.audioIncluded };
}

async function startMuxedRecording(session) {
  const videoTrack = session.stream.getVideoTracks()[0];
  if (!videoTrack) throw new Error('The captured tab did not provide a video track.');

  const videoSettings = videoTrack.getSettings();
  const width = Math.max(2, Math.floor((videoSettings.width || 1280) / 2) * 2);
  const height = Math.max(2, Math.floor((videoSettings.height || 720) / 2) * 2);
  const frameRate = Math.min(60, Math.max(1, Math.round(videoSettings.frameRate || 30)));
  const audioTrack = session.stream.getAudioTracks()[0] || null;
  const audioSettings = audioTrack?.getSettings() || {};
  const sampleRate = Math.round(audioSettings.sampleRate || 48000);
  const numberOfChannels = Math.max(1, Math.round(audioSettings.channelCount || 2));
  const isMp4 = session.format === 'muxed-mp4';

  const videoConfig = await findSupportedConfig(globalThis.VideoEncoder, isMp4 ? [
    { codec: 'avc1.42001f', width, height, bitrate: 6000000, framerate: frameRate, avc: { format: 'avc' } },
    { codec: 'avc1.4d001f', width, height, bitrate: 6000000, framerate: frameRate, avc: { format: 'avc' } },
  ] : [
    { codec: 'vp09.00.10.08', width, height, bitrate: 5000000, framerate: frameRate },
    { codec: 'vp8', width, height, bitrate: 5000000, framerate: frameRate },
  ], isMp4 ? 'MP4/H.264' : 'WebM');

  const audioConfig = audioTrack ? await findSupportedConfig(globalThis.AudioEncoder, isMp4 ? [
    { codec: 'mp4a.40.2', sampleRate, numberOfChannels, bitrate: 128000 },
  ] : [
    { codec: 'opus', sampleRate, numberOfChannels, bitrate: 128000 },
  ], isMp4 ? 'MP4/AAC audio' : 'WebM/Opus audio') : null;

  const library = isMp4 ? globalThis.Mp4Muxer : globalThis.WebMMuxer;
  if (!library?.Muxer || !library?.ArrayBufferTarget) throw new Error('The licensed recording library did not load.');
  const target = new library.ArrayBufferTarget();
  const muxer = new library.Muxer(isMp4 ? {
    target,
    video: { codec: 'avc', width, height, frameRate },
    audio: audioConfig ? { codec: 'aac', numberOfChannels, sampleRate } : undefined,
    fastStart: 'in-memory',
    firstTimestampBehavior: audioConfig ? 'cross-track-offset' : 'offset',
  } : {
    target,
    video: { codec: videoConfig.codec.startsWith('vp8') ? 'V_VP8' : 'V_VP9', width, height, frameRate },
    audio: audioConfig ? { codec: 'A_OPUS', numberOfChannels, sampleRate } : undefined,
    firstTimestampBehavior: 'offset',
  });

  const rememberFailure = (error) => { session.failure = error instanceof Error ? error : new Error(String(error)); };
  const videoEncoder = new globalThis.VideoEncoder({
    output: (chunk, metadata) => {
      try { muxer.addVideoChunk(chunk, metadata); } catch (error) { rememberFailure(error); }
    },
    error: rememberFailure,
  });
  videoEncoder.configure(videoConfig);
  session.encoders.push(videoEncoder);
  session.pumps.push(pumpVideo(session, videoTrack, videoEncoder, frameRate));

  if (audioTrack && audioConfig) {
    const audioEncoder = new globalThis.AudioEncoder({
      output: (chunk, metadata) => {
        try { muxer.addAudioChunk(chunk, metadata); } catch (error) { rememberFailure(error); }
      },
      error: rememberFailure,
    });
    audioEncoder.configure(audioConfig);
    session.encoders.push(audioEncoder);
    session.pumps.push(pumpAudio(session, audioTrack, audioEncoder));
  }

  session.muxer = muxer;
  session.target = target;
  session.audioIncluded = Boolean(audioConfig);
  return {
    ok: true,
    format: session.format,
    mimeType: isMp4 ? 'video/mp4' : 'video/webm',
    audioIncluded: session.audioIncluded,
  };
}

async function startRecording(streamId, requestedFormat) {
  if (activeRecording) throw new Error('A recording is already running.');
  if (typeof streamId !== 'string' || streamId.length < 8) throw new Error('Invalid capture stream.');
  const format = ViewCascadeCore.normalizeRecordingFormat(requestedFormat);
  const session = {
    format,
    stream: null,
    audioContext: null,
    readers: [],
    encoders: [],
    pumps: [],
    stopping: false,
    failure: null,
  };
  activeRecording = session;

  try {
    session.stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      mandatory: {
        chromeMediaSource: 'tab',
        chromeMediaSourceId: streamId,
      },
    },
    video: {
      mandatory: {
        chromeMediaSource: 'tab',
        chromeMediaSourceId: streamId,
      },
    },
  });

    if (session.stream.getAudioTracks().length) {
      session.audioContext = new AudioContext();
      const source = session.audioContext.createMediaStreamSource(session.stream);
      source.connect(session.audioContext.destination);
    }

    return format === 'raw-webm' ? startNativeWebm(session) : startMuxedRecording(session);
  } catch (error) {
    stopTracks(session);
    activeRecording = null;
    throw error;
  }
}

async function stopRecording() {
  const session = activeRecording;
  if (!session || session.stopping) return { ok: false, error: 'No recording is running.' };
  session.stopping = true;

  try {
    let blob;
    if (session.format === 'raw-webm') {
      const completed = new Promise((resolve) => session.recorder.addEventListener('stop', resolve, { once: true }));
      session.recorder.stop();
      await completed;
      blob = new Blob(session.chunks, { type: session.recorder.mimeType || 'video/webm' });
    } else {
      await Promise.allSettled(session.readers.map((reader) => reader.cancel()));
      stopTracks(session);
      await Promise.allSettled(session.pumps);
      for (const encoder of session.encoders) await encoder.flush();
      if (session.failure) throw session.failure;
      for (const encoder of session.encoders) encoder.close();
      session.muxer.finalize();
      blob = new Blob([session.target.buffer], { type: session.format === 'muxed-mp4' ? 'video/mp4' : 'video/webm' });
    }

    const extension = session.format === 'muxed-mp4' ? 'mp4' : 'webm';
    downloadBlob(blob, extension);
    return {
      ok: true,
      bytes: blob.size,
      format: session.format,
      audioIncluded: session.audioIncluded,
    };
  } finally {
    for (const encoder of session.encoders) {
      if (encoder.state !== 'closed') {
        try { encoder.close(); } catch { /* Best-effort encoder cleanup after a failed export. */ }
      }
    }
    stopTracks(session);
    activeRecording = null;
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.target !== 'offscreen') return false;
  if (message.type === 'viewcascade:offscreen-start') {
    startRecording(message.streamId, message.format)
      .then(sendResponse)
      .catch((error) => {
        sendResponse({ ok: false, error: error.message });
      });
    return true;
  }
  if (message.type === 'viewcascade:offscreen-stop') {
    stopRecording().then(sendResponse).catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  return false;
});
