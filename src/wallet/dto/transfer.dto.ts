import { IsNotEmpty, IsString, IsNumber, IsPositive, Min } from 'class-validator';

export class TransferDto {
  @IsNotEmpty()
  @IsString()
  toWalletId!: string;

  @IsNotEmpty()
  @IsNumber()
  @IsPositive()
  @Min(0.01)
  amount!: number;
}
