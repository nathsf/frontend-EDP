const soles = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' })

export const formatoSoles = (monto: number) => soles.format(monto)
