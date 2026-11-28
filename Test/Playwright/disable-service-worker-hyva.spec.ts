import {test, HYVA_THEME} from './lib/disable-service-worker';
import {defineDisableServiceWorkerTests} from './lib/disable-service-worker-tests';

test.describe('Disable service worker in admin (Hyva)', function () {
    defineDisableServiceWorkerTests(HYVA_THEME);
});
