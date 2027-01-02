import { Controller, Get, Inject } from '@nestjs/common';
import type { Journey, Progress } from '@sanvad/contracts';
import { CurrentPrincipal, type Principal } from '../http/principal.js';
import { ProgressService } from './progress.service.js';

@Controller('v1')
export class ProgressController {
  constructor(@Inject(ProgressService) private readonly service: ProgressService) {}

  @Get('progress')
  progress(@CurrentPrincipal() { userId }: Principal): Promise<Progress> {
    return this.service.progress(userId);
  }

  @Get('journey')
  journey(@CurrentPrincipal() { userId }: Principal): Promise<Journey> {
    return this.service.journey(userId);
  }
}
