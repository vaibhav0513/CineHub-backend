import { IsString, IsArray, ArrayNotEmpty, ArrayMaxSize } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LockSeatsDto {
  @ApiProperty({ example: 'show-uuid-here', description: 'Show ID to lock seats for' })
  @IsString()
  showId: string;

  @ApiProperty({
    example: ['D4', 'D5', 'D6'],
    description: 'Seat IDs to lock. Max 8 seats per booking.',
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(8)
  @IsString({ each: true })
  seatIds: string[];
}

export class UnlockSeatsDto {
  @ApiProperty({ example: 'show-uuid-here' })
  @IsString()
  showId: string;

  @ApiProperty({ example: ['D4', 'D5'] })
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  seatIds: string[];
}