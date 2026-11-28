<?php
declare(strict_types=1);

namespace Yireo\DisableServiceWorkerInAdmin\Test\Integration\Controller;

use Magento\Framework\App\Response\Http as HttpResponse;
use Magento\TestFramework\Fixture\AppArea;
use Magento\TestFramework\TestCase\AbstractBackendController;

#[AppArea('adminhtml')]
class DashboardTest extends AbstractBackendController
{
    protected function setUp(): void
    {
        $this->resource = 'Magento_Backend::dashboard';
        $this->uri = 'backend/admin/dashboard/index';
        $this->httpMethod = 'GET';
        parent::setUp();
    }

    public function testDashboardContainsScriptOnce(): void
    {
        $this->dispatch('backend/admin/dashboard/index');
        $response = $this->getResponse();
        $this->assertInstanceOf(HttpResponse::class, $response);
        $body = (string)$response->getBody();

        $this->assertSame(200, $response->getHttpResponseCode());
        $this->assertSame(1, substr_count($body, 'yireo_disable_service_worker_reloaded'));
        $this->assertSame(1, substr_count($body, 'navigator.serviceWorker.getRegistrations()'));

        $bodyPosition = strpos($body, '<body');
        $this->assertIsInt($bodyPosition);
        $this->assertGreaterThan($bodyPosition, strpos($body, 'yireo_disable_service_worker_reloaded'));
    }
}
