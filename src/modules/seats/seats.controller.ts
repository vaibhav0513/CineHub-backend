import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import { SeatsService } from './seats.service';
import { LockSeatsDto, UnlockSeatsDto } from './dto/lock-seats.dto';
import { JwtAuthGuard } from '../../shared/guards/jwt-auth.guard';
import { CurrentUser } from '../../shared/decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';

@ApiTags('seats')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('seats')
export class SeatsController {
  constructor(private readonly seatsService: SeatsService) {}

  // GET /api/v1/seats/show/:showId
  // Get full seat map for a show — used to render the seat selection UI
  @Get('show/:showId')
  @ApiOperation({ summary: 'Get seat map for a show' })
  @ApiParam({ name: 'showId', description: 'Show UUID' })
  @ApiResponse({ status: 200, description: 'Seat map with availability status' })
  @ApiResponse({ status: 404, description: 'Show not found' })
  getSeatMap(@Param('showId') showId: string) {
    return this.seatsService.getSeatMap(showId);
  }

  // GET /api/v1/seats/show/:showId/summary
  // Get availability counts per seat type — used for the "Fast Filling" badge
  @Get('show/:showId/summary')
  @ApiOperation({ summary: 'Get seat availability summary by type' })
  @ApiParam({ name: 'showId', description: 'Show UUID' })
  @ApiResponse({ status: 200, description: 'Summary with counts per seat type' })
  getAvailabilitySummary(@Param('showId') showId: string) {
    return this.seatsService.getAvailabilitySummary(showId);
  }

  // POST /api/v1/seats/lock
  // Lock seats with 10 minute Redis TTL
  // If any seat is already locked by someone else, throws 409 Conflict
  @Post('lock')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Lock seats for 10 minutes (Redis TTL)' })
  @ApiResponse({ status: 200, description: 'Seats locked successfully with TTL' })
  @ApiResponse({ status: 409, description: 'One or more seats already taken' })
  @ApiResponse({ status: 400, description: 'Invalid seat IDs' })
  lockSeats(@Body() dto: LockSeatsDto, @CurrentUser() user: User) {
    return this.seatsService.lockSeats(dto, user.id);
  }

  // DELETE /api/v1/seats/unlock
  // Release seat lock — called when user cancels selection or navigates away
  @Delete('unlock')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Release seat locks' })
  @ApiResponse({ status: 200, description: 'Seats unlocked' })
  unlockSeats(@Body() dto: UnlockSeatsDto, @CurrentUser() user: User) {
    return this.seatsService.unlockSeats(dto, user.id);
  }

  // POST /api/v1/seats/show/:showId/generate
  // Generate seats for a new show from venue layout
  // Called internally when a new show is created
  @Post('show/:showId/generate')
  @ApiOperation({ summary: 'Generate seats for a show from venue layout' })
  @ApiParam({ name: 'showId', description: 'Show UUID' })
  @ApiResponse({ status: 201, description: 'Seats generated successfully' })
  generateSeats(
    @Param('showId') showId: string,
    @Body('venueId') venueId: string,
  ) {
    return this.seatsService.generateSeatsForShow(showId, venueId);
  }
}