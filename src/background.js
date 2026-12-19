'use strict';

const RULE_BASE = 100000;
const activeRules = new Map();

function isPreviewableUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function ruleIdForTab(tabId) {
  return RULE_BASE + (Math.abs(Number(tabId)) % 900000);
}

function exactHostRegex(urlValue) {
  const url = new URL(urlValue);
  const escapedHost = url.hostname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return `^https?://${escapedHost}(?::[0-9]+)?(?:[/?#]|$)`;
}

async function removeCompatibilityRule(tabId) {
  const ruleId = activeRules.get(tabId) || ruleIdForTab(tabId);
  try {
    await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [ruleId] });
  } catch (error) {
    console.warn('ViewCascade could not remove its temporary compatibility rule.', error);
  }
  activeRules.delete(tabId);
}

async function enableCompatibilityRule(tabId, pageUrl) {
  if (!Number.isInteger(tabId) || !isPreviewableUrl(pageUrl)) throw new Error('Unsupported tab.');
  const ruleId = ruleIdForTab(tabId);
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [ruleId],
    addRules: [{
      id: ruleId,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        responseHeaders: [
          { header: 'x-frame-options', operation: 'remove' },
          { header: 'content-security-policy', operation: 'remove' },
        ],
      },
      condition: {
        regexFilter: exactHostRegex(pageUrl),
        resourceTypes: ['sub_frame'],
        tabIds: [tabId],
      },
    }],
  });
  activeRules.set(tabId, ruleId);
}

async function ensureOffscreenDocument() {
  const existing = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (existing.length) return;
  await chrome.offscreen.createDocument({
    url: 'src/offscreen.html',
    reasons: ['USER_MEDIA'],
    justification: 'Record the active tab only after the user presses Record in ViewCascade.',
  });
}

async function openWorkspace(tab) {
  if (!tab || !Number.isInteger(tab.id) || !isPreviewableUrl(tab.url)) {
    await chrome.action.setBadgeBackgroundColor({ color: '#B42318' });
    await chrome.action.setBadgeText({ tabId: tab?.id, text: '!' });
    return;
  }
  await chrome.scripting.insertCSS({ target: { tabId: tab.id }, files: ['src/workspace.css'] });
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ['src/core.js', 'src/content.js'],
  });
  await chrome.action.setBadgeText({ tabId: tab.id, text: '' });
}

chrome.action.onClicked.addListener((tab) => {
  openWorkspace(tab).catch((error) => console.error('ViewCascade could not open.', error));
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const tabId = sender.tab?.id;
  const pageUrl = sender.tab?.url;
  if (!message || typeof message.type !== 'string') return false;

  if (message.type === 'viewcascade:close') {
    if (Number.isInteger(tabId)) removeCompatibilityRule(tabId);
    return false;
  }

  if (message.type === 'viewcascade:compatibility') {
    (async () => {
      if (!Number.isInteger(tabId) || !isPreviewableUrl(pageUrl)) throw new Error('Unsupported tab.');
      if (message.enabled === true) await enableCompatibilityRule(tabId, pageUrl);
      else await removeCompatibilityRule(tabId);
      sendResponse({ ok: true, enabled: message.enabled === true });
    })().catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === 'viewcascade:capture') {
    (async () => {
      const dataUrl = await chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: 'png' });
      sendResponse({ ok: true, dataUrl });
    })().catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === 'viewcascade:record-start') {
    (async () => {
      if (!Number.isInteger(tabId)) throw new Error('No active tab.');
      await ensureOffscreenDocument();
      const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
      const response = await chrome.runtime.sendMessage({
        target: 'offscreen',
        type: 'viewcascade:offscreen-start',
        streamId,
        format: message.format,
      });
      sendResponse(response || { ok: false, error: 'Recorder did not respond.' });
    })().catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === 'viewcascade:record-stop') {
    chrome.runtime.sendMessage({ target: 'offscreen', type: 'viewcascade:offscreen-stop' })
      .then((response) => sendResponse(response || { ok: false, error: 'Recorder did not respond.' }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  return false;
});

chrome.tabs.onRemoved.addListener((tabId) => removeCompatibilityRule(tabId));
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url) removeCompatibilityRule(tabId);
});
