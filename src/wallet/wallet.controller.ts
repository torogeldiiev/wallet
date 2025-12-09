import { Controller, Get, Post, Body, Param, Headers, HttpCode, HttpStatus } from '@nestjs/common';
import { WalletService } from './wallet.service';
import { DepositDto } from './dto/deposit.dto';
import { WithdrawDto } from './dto/withdraw.dto';
import { TransferDto } from './dto/transfer.dto';

@Controller('wallet')
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  @Post(':id/deposit')
  @HttpCode(HttpStatus.OK)
  async deposit(
    @Param('id') id: string,
    @Body() depositDto: DepositDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.walletService.deposit(id, depositDto, idempotencyKey);
  }

  @Post(':id/withdraw')
  @HttpCode(HttpStatus.OK)
  async withdraw(
    @Param('id') id: string,
    @Body() withdrawDto: WithdrawDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.walletService.withdraw(id, withdrawDto, idempotencyKey);
  }

  @Post(':id/transfer')
  @HttpCode(HttpStatus.OK)
  async transfer(
    @Param('id') fromWalletId: string,
    @Body() transferDto: TransferDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.walletService.transfer(fromWalletId, transferDto, idempotencyKey);
  }

  @Get(':id')
  async getBalance(@Param('id') id: string) {
    return this.walletService.getBalance(id);
  }

  @Get(':id/history')
  async getHistory(@Param('id') id: string) {
    return this.walletService.getHistory(id);
  }
}
