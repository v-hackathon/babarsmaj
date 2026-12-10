import { Controller, Get, Query, Res, BadRequestException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Public } from '../common/decorators/auth.decorators';
import { StorageService } from './storage.module';

@ApiTags('Storage')
@Controller('storage')
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @Public()
  @Get('signed')
  async downloadSigned(
    @Query('key') key: string,
    @Query('expires') expires: string,
    @Query('sig') sig: string,
    @Res() res: Response,
  ): Promise<void> {
    if (!key || !expires || !sig) {
      throw new BadRequestException('Missing signed parameters');
    }
    const { buffer, fileName } = await this.storageService.readSignedLocalFile(
      key,
      Number(expires),
      sig,
    );
    const ext = fileName.split('.').pop()?.toLowerCase();
    const safeFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_') || 'download';
    const mimeMap: Record<string, string> = {
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp',
      pdf: 'application/pdf',
      mp4: 'video/mp4',
      webm: 'video/webm',
      mov: 'video/quicktime',
    };
    const resolvedMime = ext && mimeMap[ext] ? mimeMap[ext] : 'application/octet-stream';
    const disposition = resolvedMime === 'application/octet-stream' ? 'attachment' : 'inline';
    res.setHeader('Content-Type', resolvedMime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('Content-Disposition', `${disposition}; filename="${safeFileName}"`);
    res.send(buffer);
  }
}
