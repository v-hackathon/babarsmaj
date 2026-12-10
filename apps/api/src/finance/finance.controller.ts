import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  RawBodyRequest,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { ExpenseStatus } from '@prisma/client';
import { AuthUserSummary, PERMISSIONS } from '@babar/shared-types';
import { CurrentUser, Public, RequirePermissions } from '../common/decorators/auth.decorators';
import { FinanceService } from './finance.service';

@ApiTags('Donations & Finance')
@Controller()
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Public()
  @Get('donations/campaigns')
  campaigns() {
    return this.financeService.listPublicCampaigns();
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.DONATIONS_MANAGE)
  @Post('donations/campaigns')
  createCampaign(@Body() body: any) {
    return this.financeService.createCampaign(body);
  }

  @Public()
  @Post('donations')
  donate(
    @CurrentUser() actor: AuthUserSummary | undefined,
    @Body() body: unknown,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.financeService.createDonation(actor, body, idempotencyKey);
  }

  @ApiBearerAuth()
  @Get('donations/me')
  myDonations(@CurrentUser('id') userId: string) {
    return this.financeService.myDonations(userId);
  }

  @ApiBearerAuth()
  @Get('donations/:id/receipt-pdf')
  async receiptPdf(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const pdf = await this.financeService.generateReceiptPdf(actor, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="receipt-${id.slice(0, 8)}.pdf"`);
    res.send(pdf);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.FINANCE_READ)
  @Get('donations/admin')
  adminDonations() {
    return this.financeService.listDonationsAdmin();
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.DONATIONS_MANAGE)
  @Post('donations/admin/:id/confirm')
  confirmDonation(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body('gatewayPaymentId') gatewayPaymentId?: string,
  ) {
    return this.financeService.confirmDonationPayment(actor, id, gatewayPaymentId);
  }

  @Public()
  @Post('donations/webhook')
  webhook(
    @Headers('x-razorpay-signature') signature: string,
    @Req() req: RawBodyRequest<Request>,
    @Body() payload: Record<string, any>,
  ) {
    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(payload || {});
    return this.financeService.handlePaymentWebhook(signature, rawBody, payload);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.EXPENSES_MANAGE)
  @Post('expenses')
  createExpense(@CurrentUser() actor: AuthUserSummary, @Body() body: any) {
    return this.financeService.createExpense(actor, body);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.FINANCE_READ)
  @Get('expenses/admin')
  adminExpenses() {
    return this.financeService.listExpensesAdmin();
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.FINANCE_APPROVE)
  @Patch('expenses/admin/:id/approve')
  approveExpense(
    @CurrentUser() actor: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: { decision: ExpenseStatus; remarks?: string },
  ) {
    return this.financeService.approveExpense(actor, id, body);
  }
}
