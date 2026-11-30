import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { ProductListQuery } from './catalog.dto';
import { ProductSlugPipe } from './product-slug.pipe';

@Controller('v1/products')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  list(@Query() query: ProductListQuery) {
    return this.catalog.list(query);
  }

  @Get(':slug')
  async detail(@Param('slug', ProductSlugPipe) slug: string) {
    const product = await this.catalog.findBySlug(slug);
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }
}
