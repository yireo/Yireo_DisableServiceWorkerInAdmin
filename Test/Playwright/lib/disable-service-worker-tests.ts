import {
    test,
    expect,
    configure,
    serveTestWorkers,
    countNavigations,
    registerWorker,
    getRegisteredScopes,
    isControlled,
    getReloadFlag,
    openStorefront,
    openAdmin,
    loginAsAdmin,
    ROOT_WORKER,
    STATIC_WORKER,
    RELOAD_FLAG,
} from './disable-service-worker';

/**
 * Shared test cases for Luma and Hyva, registering a real service worker on the storefront before entering the admin
 */
export function defineDisableServiceWorkerTests(theme: string) {
    test.beforeEach(async ({page, context}) => {
        await configure(page, theme);
        await serveTestWorkers(context);
    });

    test('the storefront does not contain the admin script', async ({page}) => {
        await openStorefront(page);
        expect(await page.content()).not.toContain(RELOAD_FLAG);

        await registerWorker(page, ROOT_WORKER);
        await page.reload();
        expect(await getRegisteredScopes(page)).toEqual(['/']);
        expect(await isControlled(page)).toBe(true);
    });

    test('a storefront service worker is unregistered in the admin with a single reload', async ({page}) => {
        await loginAsAdmin(page);
        await openStorefront(page);
        await registerWorker(page, ROOT_WORKER);

        const navigations = countNavigations(page);
        await openAdmin(page);

        await expect.poll(navigations, 'The admin reloads once').toBe(2);
        await page.waitForLoadState('load');
        await expect.poll(() => getRegisteredScopes(page)).toEqual([]);
        expect(await isControlled(page)).toBe(false);
        expect(await getReloadFlag(page)).toBeNull();
        await expect(page.locator('#username')).toHaveCount(0);

        await page.waitForTimeout(1000);
        expect(navigations(), 'The admin does not keep reloading').toBe(2);
    });

    test('a service worker outside of the admin scope is kept', async ({page}) => {
        await loginAsAdmin(page);
        await openStorefront(page);
        await registerWorker(page, ROOT_WORKER);
        await registerWorker(page, STATIC_WORKER);
        expect(await getRegisteredScopes(page)).toEqual(['/', '/static/']);

        const navigations = countNavigations(page);
        await openAdmin(page);

        await expect.poll(navigations).toBe(2);
        await page.waitForLoadState('load');
        await expect.poll(() => getRegisteredScopes(page)).toEqual(['/static/']);
    });

    test('a service worker is unregistered on the admin login page', async ({page}) => {
        await openStorefront(page);
        await registerWorker(page, ROOT_WORKER);

        const navigations = countNavigations(page);
        await openAdmin(page);

        await expect.poll(navigations).toBe(2);
        await page.waitForLoadState('load');
        await expect(page.locator('#username')).toBeVisible();
        await expect.poll(() => getRegisteredScopes(page)).toEqual([]);
        expect(await isControlled(page)).toBe(false);
    });

    test('a service worker is unregistered under a strict admin CSP', async ({page}) => {
        await configure(page, theme, {
            'csp/mode/admin/report_only': 0,
            'csp/policies/admin/scripts/inline': 0,
        });

        await loginAsAdmin(page);
        await openStorefront(page);
        await registerWorker(page, ROOT_WORKER);

        const navigations = countNavigations(page);
        await openAdmin(page);

        await expect.poll(navigations).toBe(2);
        await page.waitForLoadState('load');
        await expect.poll(() => getRegisteredScopes(page)).toEqual([]);

        const nonces = await page.evaluate(flag => Array.from(document.scripts)
            .filter(script => (script.textContent ?? '').includes(flag))
            .map(script => script.nonce), RELOAD_FLAG);
        expect(nonces).toHaveLength(1);
        expect(nonces[0], 'The admin script has a CSP nonce').toBeTruthy();
    });

    test('a service worker can be registered again on the storefront after visiting the admin', async ({page}) => {
        await loginAsAdmin(page);
        await openStorefront(page);
        await registerWorker(page, ROOT_WORKER);

        await openAdmin(page);
        await expect.poll(() => getRegisteredScopes(page)).toEqual([]);

        await openStorefront(page);
        await registerWorker(page, ROOT_WORKER);
        await page.reload();
        expect(await getRegisteredScopes(page)).toEqual(['/']);
        expect(await isControlled(page)).toBe(true);
    });
}
