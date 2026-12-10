import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { chromium } from 'playwright-core';
import * as fs from 'fs';

@Injectable()
export class PdfService {
  private readonly logger = new Logger(PdfService.name);

  constructor(private readonly configService: ConfigService) {}

  private resolveBrowserExecutable(): string | undefined {
    const configured = this.configService.get<string>('CHROMIUM_EXECUTABLE_PATH');
    if (configured && fs.existsSync(configured)) return configured;

    const candidates = [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/usr/bin/google-chrome',
    ];
    return candidates.find((p) => fs.existsSync(p));
  }

  async renderHtmlToPdf(html: string): Promise<Buffer> {
    const executablePath = this.resolveBrowserExecutable();
    if (!executablePath) {
      throw new Error(
        'No Chromium/Chrome/Edge executable found. Set CHROMIUM_EXECUTABLE_PATH.',
      );
    }

    const browser = await chromium.launch({
      executablePath,
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    let page: Awaited<ReturnType<typeof browser.newPage>> | null = null;
    try {
      page = await browser.newPage();
      await page.route('**/*', (route) => {
        const url = route.request().url();
        if (url === 'about:blank' || url.startsWith('data:') || url.startsWith('blob:')) {
          return route.continue();
        }
        return route.abort();
      });
      await page.setContent(html, { waitUntil: 'load', timeout: 15000 });
      const pdfBytes = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: { top: '16mm', right: '14mm', bottom: '16mm', left: '14mm' },
      });
      return Buffer.from(pdfBytes);
    } catch (err) {
      this.logger.error('Failed to render PDF', err);
      throw err;
    } finally {
      if (page) {
        await page.close().catch(() => {});
      }
      await browser.close();
    }
  }
}

@Global()
@Module({
  providers: [PdfService],
  exports: [PdfService],
})
export class PdfModule {}
