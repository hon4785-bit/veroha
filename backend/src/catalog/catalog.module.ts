import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';
import { ProductSlugPipe } from './product-slug.pipe';

@Module({
  imports: [PrismaModule],
  controllers: [CatalogController],
  providers: [CatalogService, ProductSlugPipe],
})
export class CatalogModule {}
