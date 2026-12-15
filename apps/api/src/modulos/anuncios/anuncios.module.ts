import { Module } from '@nestjs/common'
import { AnunciosController } from './anuncios.controller'

@Module({ controllers: [AnunciosController] })
export class AnunciosModule {}
