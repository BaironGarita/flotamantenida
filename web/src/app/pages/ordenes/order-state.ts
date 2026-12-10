export function orderStateTone(id: number): 'success' | 'warning' | 'danger' | 'neutral' {
  switch (id) {
    case 5:
    case 7: return 'success';
    case 6: return 'warning';
    case 4:
    case 8: return 'danger';
    default: return 'neutral';
  }
}
