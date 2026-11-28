<?php
declare(strict_types=1);

namespace Yireo\DisableServiceWorkerInAdmin\Test\Integration;

use Magento\Framework\View\Result\PageFactory;
use Magento\TestFramework\Fixture\AppArea;
use Magento\TestFramework\Helper\Bootstrap;
use PHPUnit\Framework\TestCase;

#[AppArea('frontend')]
class FrontendLayoutTest extends TestCase
{
    public function testBlockIsNotAddedToFrontendLayout(): void
    {
        $pageFactory = Bootstrap::getObjectManager()->get(PageFactory::class);
        $this->assertInstanceOf(PageFactory::class, $pageFactory);
        $page = $pageFactory->create();
        $page->addDefaultHandle();
        $page->getConfig()->setPageLayout('1column');
        $layout = $page->getLayout();

        $this->assertNotEmpty($layout->getAllBlocks());
        $this->assertFalse($layout->getBlock('yireo.disable_service_worker'));
    }
}
