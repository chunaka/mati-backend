import { Controller, Get } from '@nestjs/common';
import { ProductosService } from './productos.service.js';

@Controller('productos')
export class ProductosController {
  constructor(private productosService: ProductosService) {}

  @Get()
  listar() {
    return this.productosService.listar();
  }
}
