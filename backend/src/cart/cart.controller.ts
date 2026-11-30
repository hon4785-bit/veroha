import {
  Body, Controller, Delete, Get, Headers, HttpCode, Param, Post, Put, UnauthorizedException,
} from '@nestjs/common';
import { ProductSlugPipe } from '../catalog/product-slug.pipe';
import { SetCartItemDto } from './cart.dto';
import { CartService } from './cart.service';

function tokenFromHeader(header: string | undefined): string {
  const match = /^Bearer ([A-Za-z0-9_-]{43})(?![\s\S])/.exec(header ?? '');
  if (!match) throw new UnauthorizedException();
  return match[1];
}

@Controller('v1/cart')
export class CartController {
  constructor(private readonly cart: CartService) {}

  @Post()
  create() {
    return this.cart.create();
  }

  @Get()
  get(@Headers('authorization') authorization: string | undefined) {
    return this.cart.get(tokenFromHeader(authorization));
  }

  @Put('items/:slug')
  setItem(
    @Headers('authorization') authorization: string | undefined,
    @Param('slug', ProductSlugPipe) slug: string,
    @Body() body: SetCartItemDto,
  ) {
    return this.cart.setItem(tokenFromHeader(authorization), slug, body.quantity);
  }

  @Delete('items/:slug')
  @HttpCode(200)
  removeItem(
    @Headers('authorization') authorization: string | undefined,
    @Param('slug', ProductSlugPipe) slug: string,
  ) {
    return this.cart.removeItem(tokenFromHeader(authorization), slug);
  }
}
