import {Page} from '@playwright/test';
import {test, expect, configure, countNavigations, openAdmin, LUMA_THEME, RELOAD_FLAG} from './lib/disable-service-worker';

type FakeServiceWorker = {
    supported?: boolean,
    controlled?: boolean,
    unregisterResult?: boolean,
    getRegistrationsFails?: boolean,
    storageThrows?: boolean,
    presetFlag?: boolean,
};

/**
 * Replace navigator.serviceWorker with a fake, to test the edge cases of the admin script without real service workers
 */
async function fakeServiceWorker(page: Page, options: FakeServiceWorker) {
    await page.addInitScript(({options, flag}) => {
        const win = window as any;
        win.__yireoDswUnregistered = [];

        if (options.presetFlag) {
            sessionStorage.setItem(flag, '1');
        }

        if (options.storageThrows) {
            Object.defineProperty(window, 'sessionStorage', {
                configurable: true,
                get: () => {
                    throw new DOMException('Access denied', 'SecurityError');
                },
            });
        }

        if (options.supported === false) {
            delete (Navigator.prototype as any).serviceWorker;
            return;
        }

        const createRegistration = (path: string) => ({
            scope: location.origin + path,
            unregister: () => {
                win.__yireoDswUnregistered.push(path);
                return Promise.resolve(options.unregisterResult ?? true);
            },
        });

        Object.defineProperty(Navigator.prototype, 'serviceWorker', {
            configurable: true,
            get: () => ({
                controller: options.controlled ? {} : null,
                getRegistrations: () => options.getRegistrationsFails
                    ? Promise.reject(new Error('getRegistrations failed'))
                    : Promise.resolve([createRegistration('/'), createRegistration('/static/')]),
            }),
        });
    }, {options, flag: RELOAD_FLAG});
}

async function getUnregistered(page: Page): Promise<string[]> {
    return page.evaluate(() => (window as any).__yireoDswUnregistered);
}

async function getReloadFlag(page: Page): Promise<string | null> {
    return page.evaluate(flag => sessionStorage.getItem(flag), RELOAD_FLAG);
}

test.describe('Disable service worker in admin (script behaviour)', function () {
    const pageErrors: string[] = [];

    test.beforeEach(async ({page}) => {
        pageErrors.length = 0;
        page.on('pageerror', error => pageErrors.push(error.message));
        await configure(page, LUMA_THEME);
    });

    test('nothing happens without service worker support', async ({page}) => {
        await fakeServiceWorker(page, {supported: false});
        const navigations = countNavigations(page);

        await openAdmin(page);
        await expect(page.locator('#username')).toBeVisible();
        await page.waitForTimeout(1000);

        expect(await page.evaluate(() => 'serviceWorker' in navigator)).toBe(false);
        expect(navigations()).toBe(1);
        expect(pageErrors).toEqual([]);
    });

    test('only workers covering the admin are unregistered, without a reload when not controlled', async ({page}) => {
        await fakeServiceWorker(page, {controlled: false, presetFlag: true});
        const navigations = countNavigations(page);

        await openAdmin(page);

        await expect.poll(() => getUnregistered(page)).toEqual(['/']);
        expect(await getReloadFlag(page), 'The reload flag is cleared').toBeNull();
        await page.waitForTimeout(1000);
        expect(navigations()).toBe(1);
        expect(pageErrors).toEqual([]);
    });

    test('a controlled page reloads only once', async ({page}) => {
        await fakeServiceWorker(page, {controlled: true});
        const navigations = countNavigations(page);

        await openAdmin(page);

        await expect.poll(navigations).toBe(2);
        await page.waitForLoadState('load');
        await expect.poll(() => getUnregistered(page)).toEqual(['/']);
        expect(await getReloadFlag(page)).toBe('1');
        await page.waitForTimeout(1000);
        expect(navigations(), 'The admin does not keep reloading').toBe(2);
        expect(pageErrors).toEqual([]);
    });

    test('a controlled page does not reload when sessionStorage is unavailable', async ({page}) => {
        await fakeServiceWorker(page, {controlled: true, storageThrows: true});
        const navigations = countNavigations(page);

        await openAdmin(page);

        await expect.poll(() => getUnregistered(page)).toEqual(['/']);
        await page.waitForTimeout(1000);
        expect(navigations()).toBe(1);
        expect(pageErrors).toEqual([]);
    });

    test('a controlled page does not reload when unregistering fails', async ({page}) => {
        await fakeServiceWorker(page, {controlled: true, unregisterResult: false});
        const navigations = countNavigations(page);

        await openAdmin(page);

        await expect.poll(() => getUnregistered(page)).toEqual(['/']);
        await page.waitForTimeout(1000);
        expect(navigations()).toBe(1);
        expect(await getReloadFlag(page)).toBeNull();
        expect(pageErrors).toEqual([]);
    });

    test('a warning is logged when the registrations can not be fetched', async ({page}) => {
        await fakeServiceWorker(page, {controlled: true, getRegistrationsFails: true});
        const warnings: string[] = [];
        page.on('console', message => {
            if (message.type() === 'warning') {
                warnings.push(message.text());
            }
        });
        const navigations = countNavigations(page);

        await openAdmin(page);

        await expect.poll(() => warnings.some(warning => warning.includes('Unable to unregister service workers'))).toBe(true);
        expect(navigations()).toBe(1);
        expect(pageErrors).toEqual([]);
    });
});
