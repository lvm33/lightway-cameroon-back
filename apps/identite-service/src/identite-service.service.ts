import { Injectable } from '@nestjs/common';

@Injectable()
export class IdentiteServiceService {
  getHello(): string {
    return 'Hello World!';
  }
}
