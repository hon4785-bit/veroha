import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { PRODUCT_SLUG } from './product-identifier.pipe';

@Injectable()
export class ProductSlugPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (value.length > 120 || !PRODUCT_SLUG.test(value)) {
      throw new BadRequestException('Invalid product slug');
    }
    return value;
  }
}
