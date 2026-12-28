import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { GuestsService } from './guests.service';
import { CreateGuestDto } from './dto/create-guest.dto';
import { UpdateGuestDto } from './dto/update-guest.dto';
import { QueryGuestsDto } from './dto/query-guests.dto';
import { ReorderEntourageDto } from './dto/reorder-entourage.dto';
import { Public } from '../auth/public.decorator';

@Controller('guests')
export class GuestsController {
  constructor(private readonly guests: GuestsService) {}

  @Get()
  findAll(@Query() query: QueryGuestsDto) {
    return this.guests.findAll(query);
  }

  @Get('stats')
  stats() {
    return this.guests.stats();
  }

  // The ONLY public guests route: entourage names + roles for the public
  // e-invite board. Declared before ':id' so it isn't captured as an id.
  @Public()
  @Get('entourage')
  entourage() {
    return this.guests.entourage();
  }

  // Auth-gated (no @Public): only a logged-in admin can set the pairing order.
  // Declared before ':id' so "entourage/order" isn't captured as an id.
  @Patch('entourage/order')
  @HttpCode(204)
  async reorderEntourage(@Body() dto: ReorderEntourageDto): Promise<void> {
    await this.guests.reorderEntourage(dto.ids);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.guests.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateGuestDto) {
    return this.guests.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateGuestDto) {
    return this.guests.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id') id: string) {
    return this.guests.remove(id);
  }
}
