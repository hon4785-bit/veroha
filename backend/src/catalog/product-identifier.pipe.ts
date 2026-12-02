import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

export const PRODUCT_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*(?![\s\S])/;
export const PRODUCT_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?![\s\S])/i;

@Injectable()
export class ProductIdentifierPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (value.length > 120 || (!PRODUCT_SLUG.test(value) && !PRODUCT_UUID.test(value))) {
      throw new BadRequestException('Invalid product identifier');
    }
    return value;
  }
}
