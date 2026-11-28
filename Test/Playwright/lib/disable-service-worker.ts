import {test, expect, BrowserContext, Page} from '@playwright/test';

export const HYVA_THEME = 'Hyva/default-csp';
export const LUMA_THEME = 'Magento/luma';

export const RELOAD_FLAG = 'yireo_disable_service_worker_reloaded';
export const ROOT_WORKER = {url: '/yireo-dsw-test-sw.js', scope: '/'};
export const STATIC_WORKER = {url: '/static/yireo-dsw-test-sw.js', scope: '/static/'};

export const ADMIN_USER = {
    username: 'disableserviceworker_admin',
    password: process.env.DISABLESERVICEWORKER_ADMIN_PASSWORD || 'P@ssw0rd1234x',
    email: 'disableserviceworker_admin@example.com',
    firstname: 'Disable',
    lastname: 'ServiceWorker',
    resources: ['Magento_Backend::admin', 'Magento_Backend::dashboard'],
};

const workerScript = `
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (event) { event.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function () {});
`;

export const adminPath = (): string => (process.env.ADMIN_PATH ?? '').trim().replace(/^\/+|\/+$/g, '') || 'admin';

/**
 * The Loki_FunctionalTests configure endpoint resets the theme to Magento/luma when `theme` is missing,
 * so the theme and the default admin CSP settings are passed with every call.
 */
export async function configure(page: Page, theme: string, config: Record<string, string | number> = {}) {
    const response = await page.request.post('/loki_functional_tests/index/configure?token=' + process.env.TEST_TOKEN, {
        form: {
            config: JSON.stringify({
                theme,
                adminUser: ADMIN_USER,
                config: {
                    'admin/security/use_form_key': 0,
                    'csp/mode/admin/report_only': 1,
                    'csp/policies/admin/scripts/inline': 1,
                    ...config,
                },
            }),
        },
    });

    const body = await response.text();
    let data: any;
    try {
        data = JSON.parse(body);
    } catch (error) {
        throw new Error(`Configure endpoint returned no JSON (status ${response.status()}): ${body.slice(0, 500)}`);
    }

    expect(data.error, 'Configure error').toBeFalsy();

    const themeErrors: string[] = data.result?.theme?.errors ?? [];
    test.skip(themeErrors.some(error => error.includes('not found')), `Theme "${theme}" is not installed`);
    expect(themeErrors, 'Configure theme errors').toEqual([]);
    expect(data.result?.adminUser?.[0]?.errors ?? [], 'Configure admin user errors').toEqual([]);
}

export async function serveTestWorkers(context: BrowserContext) {
    await context.route(/\/yireo-dsw-test-sw\.js$/, route => route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: workerScript,
    }));
}

export function countNavigations(page: Page): () => number {
    let count = 0;
    page.on('framenavigated', frame => {
        if (frame === page.mainFrame()) {
            count++;
        }
    });

    return () => count;
}

export async function registerWorker(page: Page, worker: {url: string, scope: string}) {
    const error = await page.evaluate(async ({url, scope}) => {
        try {
            const registration = await navigator.serviceWorker.register(url, {scope});
            const installing = registration.installing || registration.waiting || registration.active;
            if (installing && installing.state !== 'activated') {
                await new Promise<void>(resolve => installing.addEventListener('statechange', () => {
                    if (installing.state === 'activated') {
                        resolve();
                    }
                }));
            }
            return '';
        } catch (e) {
            return String(e);
        }
    }, worker);

    test.skip(error !== '', `The browser refuses to register a service worker: ${error}`);
}

export async function getRegisteredScopes(page: Page): Promise<string[]> {
    const scopes = await page.evaluate(async () => {
        const registrations = await navigator.serviceWorker.getRegistrations();
        return registrations.map(registration => new URL(registration.scope).pathname);
    });

    return scopes.sort();
}

export async function isControlled(page: Page): Promise<boolean> {
    return page.evaluate(() => !!navigator.serviceWorker.controller);
}

export async function getReloadFlag(page: Page): Promise<string | null> {
    return page.evaluate(flag => sessionStorage.getItem(flag), RELOAD_FLAG);
}

export async function openStorefront(page: Page) {
    const response = await page.goto('/?yireo_dsw=' + Date.now());
    expect(response?.status(), 'Storefront response').toBe(200);
}

export async function openAdmin(page: Page) {
    await page.goto('/' + adminPath() + '/');
}

export async function loginAsAdmin(page: Page) {
    await openAdmin(page);

    const usernameField = page.locator('#username');
    if (await usernameField.count() === 0) {
        return;
    }

    await usernameField.fill(ADMIN_USER.username);
    await page.locator('#login').fill(ADMIN_USER.password);
    await page.locator('.action-login').click();
    await expect(page.locator('#username'), 'Admin login failed').toHaveCount(0);
}

export {test, expect};
