import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { ProductListQuery } from './catalog.dto';
import { ProductIdentifierPipe } from './product-identifier.pipe';

@Controller('v1/products')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  list(@Query() query: ProductListQuery) {
    return this.catalog.list(query);
  }

  @Get(':identifier')
  async detail(@Param('identifier', ProductIdentifierPipe) identifier: string) {
    const product = await this.catalog.findByIdentifier(identifier);
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }
}
