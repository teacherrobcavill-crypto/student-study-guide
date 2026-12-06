import { VintageStudioSuite } from './VintageStudioSuite.js';

export { VintageStudioSuite };

const VALID_MODULES = new Set(['gated-reverb', 'dolby-compander', 'smpte-sync', 'all']);
const requestedModule = new URLSearchParams(window.location.search).get('module');
const initialModule = VALID_MODULES.has(requestedModule) ? requestedModule : 'all';

const mountContainer = document.getElementById('vst-suite-mount');
if (mountContainer) {
  new VintageStudioSuite(mountContainer, {
    initialModule
  });
}
