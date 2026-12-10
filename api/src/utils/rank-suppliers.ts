interface SupplierTerms {
  precio: { toString(): string } | number | string;
  tiempoEntregaDias: number;
}

export function rankSuppliers<T extends SupplierTerms>(suppliers: readonly T[]) {
  if (!suppliers.length) return [];

  const prices = suppliers.map(({ precio }) => Number(precio));
  const deliveryTimes = suppliers.map(({ tiempoEntregaDias }) => tiempoEntregaDias);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const minDelivery = Math.min(...deliveryTimes);
  const maxDelivery = Math.max(...deliveryTimes);
  const normalize = (value: number, min: number, max: number) =>
    max === min ? 0 : (value - min) / (max - min);

  return suppliers
    .map((supplier, index) => ({
      ...supplier,
      index,
      puntajeProveedor: Math.round((
        0.7 * normalize(Number(supplier.precio), minPrice, maxPrice)
        + 0.3 * normalize(supplier.tiempoEntregaDias, minDelivery, maxDelivery)
      ) * 10000) / 10000,
    }))
    .sort((a, b) => a.puntajeProveedor - b.puntajeProveedor
      || Number(a.precio) - Number(b.precio)
      || a.index - b.index)
    .map(({ index: _index, ...supplier }, position) => ({
      ...supplier,
      recomendado: position === 0,
    }));
}
