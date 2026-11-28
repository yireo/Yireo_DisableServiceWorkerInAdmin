import {test, LUMA_THEME} from './lib/disable-service-worker';
import {defineDisableServiceWorkerTests} from './lib/disable-service-worker-tests';

test.describe('Disable service worker in admin (Luma)', function () {
    defineDisableServiceWorkerTests(LUMA_THEME);
});
