import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

const PRODUCT_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*(?![\s\S])/;

@Injectable()
export class ProductSlugPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (value.length > 120 || !PRODUCT_SLUG.test(value)) {
      throw new BadRequestException('Invalid product slug');
    }
    return value;
  }
}
