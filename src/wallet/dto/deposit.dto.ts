import { IsNotEmpty, IsNumber, IsPositive, Min } from 'class-validator';

export class DepositDto {
  @IsNotEmpty()
  @IsNumber()
  @IsPositive()
  @Min(0.01)
  amount!: number;
}
