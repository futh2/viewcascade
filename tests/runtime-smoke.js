const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const sourceExtensionRoot = process.env.VIEWCASCADE_EXTENSION_SOURCE
  ? path.resolve(process.env.VIEWCASCADE_EXTENSION_SOURCE)
  : root;
const fixture = fs.readFileSync(path.join(__dirname, 'fixture.html'));
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'viewcascade-smoke-'));
const extensionRoot = path.join(tempRoot, 'extension');
const profileRoot = path.join(tempRoot, 'profile');
const outputRoot = path.join(root, 'output', 'playwright');
fs.mkdirSync(outputRoot, { recursive: true });

function rgbChannels(value) {
  const match = String(value).match(/[\d.]+/g);
  return match ? match.slice(0, 3).map(Number) : [0, 0, 0];
}

function luminance(rgb) {
  const linear = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(foreground, background) {
  const first = luminance(rgbChannels(foreground));
  const second = luminance(rgbChannels(background));
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

fs.cpSync(sourceExtensionRoot, extensionRoot, {
  recursive: true,
  filter: (source) => !['release', 'output', '.git'].includes(path.basename(source)),
});
const testManifestPath = path.join(extensionRoot, 'manifest.json');
const testManifest = JSON.parse(fs.readFileSync(testManifestPath, 'utf8'));
testManifest.host_permissions = ['<all_urls>'];
fs.writeFileSync(testManifestPath, JSON.stringify(testManifest, null, 2));
const server = http.createServer((_request, response) => {
  response.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'self' 'unsafe-inline'",
  });
  response.end(fixture);
});

async function run() {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const pageUrl = `http://127.0.0.1:${address.port}/fixture.html`;
  const browser = await chromium.launchPersistentContext(profileRoot, {
    headless: false,
    executablePath: path.join(process.env.LOCALAPPDATA, 'ms-playwright', 'chromium-1237', 'chrome-win64', 'chrome.exe'),
    viewport: { width: 1440, height: 1024 },
    args: [
      `--disable-extensions-except=${extensionRoot}`,
      `--load-extension=${extensionRoot}`,
      '--window-position=-2000,-2000',
      '--no-first-run',
      '--disable-default-apps',
      '--use-fake-ui-for-media-stream',
    ],
  });

  try {
    let [worker] = browser.serviceWorkers();
    if (!worker) worker = await browser.waitForEvent('serviceworker');
    const extensionId = worker.url().split('/')[2];
    const muxPage = await browser.newPage();
    await muxPage.goto(`chrome-extension://${extensionId}/src/offscreen.html`, { waitUntil: 'load' });
    const muxSmoke = await muxPage.evaluate(async () => {
      function smokeWebm() {
        const target = new WebMMuxer.ArrayBufferTarget();
        const muxer = new WebMMuxer.Muxer({
          target,
          video: { codec: 'V_VP9', width: 64, height: 64, frameRate: 30 },
        });
        muxer.addVideoChunkRaw(new Uint8Array([0x82, 0x49, 0x83, 0x42]), 'key', 0);
        muxer.finalize();
        return target.buffer.byteLength;
      }

      function smokeMp4() {
        const target = new Mp4Muxer.ArrayBufferTarget();
        const muxer = new Mp4Muxer.Muxer({
          target,
          video: { codec: 'vp9', width: 64, height: 64, frameRate: 30 },
          fastStart: 'in-memory',
        });
        muxer.addVideoChunkRaw(new Uint8Array([0x82, 0x49, 0x83, 0x42]), 'key', 0, 33333, {
          decoderConfig: {
            codec: 'vp09.00.10.08',
            codedWidth: 64,
            codedHeight: 64,
            colorSpace: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false },
          },
        });
        muxer.finalize();
        return target.buffer.byteLength;
      }

      const [h264, vp9, aac, opus] = await Promise.all([
        VideoEncoder.isConfigSupported({ codec: 'avc1.42001f', width: 64, height: 64, bitrate: 100000, framerate: 30, avc: { format: 'avc' } }),
        VideoEncoder.isConfigSupported({ codec: 'vp09.00.10.08', width: 64, height: 64, bitrate: 100000, framerate: 30 }),
        AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 }),
        AudioEncoder.isConfigSupported({ codec: 'opus', sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 }),
      ]);
      return {
        webmBytes: smokeWebm(),
        mp4Bytes: smokeMp4(),
        hasTrackProcessor: typeof MediaStreamTrackProcessor === 'function',
        hasVideoEncoder: typeof VideoEncoder === 'function',
        hasAudioEncoder: typeof AudioEncoder === 'function',
        codecSupport: { h264: h264.supported, vp9: vp9.supported, aac: aac.supported, opus: opus.supported },
      };
    });
    assert.equal(muxSmoke.webmBytes > 64, true);
    assert.equal(muxSmoke.mp4Bytes > 64, true);
    assert.equal(muxSmoke.hasTrackProcessor, true);
    assert.equal(muxSmoke.hasVideoEncoder, true);
    assert.equal(muxSmoke.hasAudioEncoder, true);
    assert.deepEqual(muxSmoke.codecSupport, { h264: true, vp9: true, aac: true, opus: true });

    async function testSyntheticMuxedRecording(format) {
      const downloadPromise = muxPage.waitForEvent('download');
      const result = await muxPage.evaluate(async (selectedFormat) => {
        const canvas = document.createElement('canvas');
        canvas.width = 160;
        canvas.height = 90;
        const context = canvas.getContext('2d');
        const stream = canvas.captureStream(30);
        const originalGetUserMedia = navigator.mediaDevices.getUserMedia;
        navigator.mediaDevices.getUserMedia = async () => stream;
        try {
          const started = await startRecording('synthetic-stream-id', selectedFormat);
          for (let frame = 0; frame < 16; frame += 1) {
            context.fillStyle = frame % 2 ? '#173f52' : '#29b8a9';
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.fillStyle = '#ffffff';
            context.fillRect(frame * 8, 30, 24, 24);
            await new Promise((resolve) => setTimeout(resolve, 34));
          }
          const stopped = await stopRecording();
          return { started, stopped };
        } finally {
          navigator.mediaDevices.getUserMedia = originalGetUserMedia;
          stream.getTracks().forEach((track) => track.stop());
        }
      }, format);
      const download = await downloadPromise;
      const destination = path.join(outputRoot, `synthetic-${format}.${format === 'muxed-mp4' ? 'mp4' : 'webm'}`);
      await download.saveAs(destination);
      assert.equal(result.started.ok, true);
      assert.equal(result.stopped.ok, true);
      assert.equal(result.stopped.bytes > 128, true);
      assert.equal(fs.statSync(destination).size, result.stopped.bytes);
      return result.stopped.bytes;
    }

    const syntheticWebmBytes = await testSyntheticMuxedRecording('muxed-webm');
    const syntheticMp4Bytes = await testSyntheticMuxedRecording('muxed-mp4');
    await muxPage.close();
    const pages = browser.pages();
    const page = pages[0] || await browser.newPage();
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' && !message.text().includes("X-Frame-Options' to 'deny'")) pageErrors.push(message.text());
    });
    await page.goto(pageUrl, { waitUntil: 'domcontentloaded' });
    const commands = await worker.evaluate(() => chrome.commands.getAll());
    assert.equal(commands.some((command) => command.name === '_execute_action' && command.shortcut === 'Ctrl+Shift+Y'), true);
    const injection = await worker.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      await chrome.scripting.insertCSS({ target: { tabId: tab.id }, files: ['src/workspace.css'] });
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['src/core.js', 'src/content.js'] });
      return tab.url;
    });
    assert.equal(injection, pageUrl);

    const host = page.locator('#viewcascade-root');
    await host.waitFor({ state: 'attached' });
    await host.locator('article.device-card').first().waitFor({ state: 'visible' });
    assert.equal(await host.locator('article.device-card').count(), 10);
    const recordingFormats = await host.locator('select[data-control="record-format"] option').evaluateAll((options) => options.map((option) => option.value));
    assert.deepEqual(recordingFormats, ['raw-webm', 'muxed-webm', 'muxed-mp4']);
    const boardMetrics = await host.locator('.board').evaluate((node) => ({
      clientWidth: node.clientWidth,
      clientHeight: node.clientHeight,
      scrollWidth: node.scrollWidth,
      scrollHeight: node.scrollHeight,
    }));
    assert.equal(boardMetrics.scrollWidth <= boardMetrics.clientWidth + 1, true);
    assert.equal(boardMetrics.scrollHeight <= boardMetrics.clientHeight + 1, true);
    assert.equal(await host.locator('button[data-mode="system"]').getAttribute('aria-pressed'), 'true');
    await host.locator('button[data-mode="light"]').click();
    assert.equal(await host.locator('.app').getAttribute('data-theme'), 'light');
    const iconMask = await host.locator('button[data-control="rotate"] .button-icon').first().evaluate((node) => getComputedStyle(node).maskImage);
    assert.notEqual(iconMask, 'none');

    await host.locator('button[data-mode="dark"]').click();
    assert.equal(await host.locator('button[data-mode="dark"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await host.locator('.app').getAttribute('data-theme'), 'dark');
    const darkStatus = await host.locator('.status').evaluate((node) => {
      const style = getComputedStyle(node);
      return { color: style.color, backgroundColor: style.backgroundColor };
    });
    assert.equal(contrastRatio(darkStatus.color, darkStatus.backgroundColor) >= 4.5, true);
    const compatibility = host.locator('button[data-control="compatibility"]');
    await compatibility.click();
    await compatibility.waitFor({ state: 'visible' });
    assert.equal(await compatibility.getAttribute('aria-pressed'), 'true');
    await page.waitForTimeout(800);
    const loadedPreviewCount = await Promise.all(page.frames().slice(1).map(async (frame) => {
      try { return await frame.title() === 'ViewCascade fixture'; } catch { return false; }
    }));
    assert.equal(loadedPreviewCount.some(Boolean), true);
    await host.locator('button[data-mode="light"]').click();
    assert.equal(await host.locator('.app').getAttribute('data-theme'), 'light');
    await page.waitForTimeout(4300);
    await page.screenshot({ path: path.join(outputRoot, 'viewcascade-overview-default.png'), fullPage: false });

    await page.setViewportSize({ width: 1180, height: 760 });
    const compactBoardMetrics = await host.locator('.board').evaluate((node) => ({
      clientWidth: node.clientWidth,
      clientHeight: node.clientHeight,
      scrollWidth: node.scrollWidth,
      scrollHeight: node.scrollHeight,
    }));
    assert.equal(compactBoardMetrics.scrollWidth <= compactBoardMetrics.clientWidth + 1, true);
    assert.equal(compactBoardMetrics.scrollHeight <= compactBoardMetrics.clientHeight + 1, true);
    await page.screenshot({ path: path.join(outputRoot, 'viewcascade-overview-compact.png'), fullPage: false });
    await page.setViewportSize({ width: 1440, height: 1024 });

    const secondKey = await host.locator('article.device-card').nth(1).getAttribute('data-key');
    await host.locator('article.device-card').nth(1).locator('.device-header').focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await host.locator('article.device-card').first().getAttribute('data-key'), secondKey);
    await host.locator('article.device-card').last().locator('button[data-control="remove-preview"]').click();
    assert.equal(await host.locator('article.device-card').count(), 9);
    const manageSizes = host.locator('button[data-control="manage-sizes"]');
    await manageSizes.click();
    assert.equal(await manageSizes.getAttribute('aria-expanded'), 'true');
    await page.screenshot({ path: path.join(outputRoot, 'viewcascade-manage-sizes.png'), fullPage: false });
    await host.locator('button[data-width="768"]').click();
    assert.equal(await host.locator('article.device-card').count(), 10);
    assert.equal(await manageSizes.getAttribute('aria-expanded'), 'false');

    const screenshotDownload = page.waitForEvent('download');
    await host.locator('button[data-control="capture-board"]').click();
    const screenshot = await screenshotDownload;
    assert.equal(screenshot.suggestedFilename(), 'viewcascade-board.png');
    await screenshot.saveAs(path.join(outputRoot, 'viewcascade-board-download.png'));

    await page.screenshot({ path: path.join(outputRoot, 'viewcascade-runtime.png'), fullPage: false });
    await host.locator('button[data-mode="light"]').click();
    assert.equal(await host.locator('.app').getAttribute('data-theme'), 'light');
    const lightIconStyle = await host.locator('button[data-control="rotate"]').first().evaluate((node) => {
      const style = getComputedStyle(node);
      return { color: style.color, backgroundColor: style.backgroundColor };
    });
    assert.notEqual(lightIconStyle.color, lightIconStyle.backgroundColor);
    const lightApp = await host.locator('.app').evaluate((node) => {
      const style = getComputedStyle(node);
      return { color: style.color, backgroundColor: style.backgroundColor };
    });
    assert.equal(contrastRatio(lightApp.color, lightApp.backgroundColor) >= 4.5, true);
    await page.screenshot({ path: path.join(outputRoot, 'viewcascade-runtime-light.png'), fullPage: false });
    await page.keyboard.press('Escape');
    await host.waitFor({ state: 'detached' });
    assert.deepEqual(pageErrors, []);
    process.stdout.write(`RUNTIME_OK extension=${extensionId} previews=10 fit=true reorder=true compatibility=true capture=true shortcut=true muxers=webm+mp4 webcodecs=true synthetic=${syntheticWebmBytes}+${syntheticMp4Bytes}\n`);
  } finally {
    await browser.close();
  }
}

run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    server.close();
    try { fs.rmSync(tempRoot, { recursive: true, force: true }); } catch { /* Best-effort temporary cleanup. */ }
  });
