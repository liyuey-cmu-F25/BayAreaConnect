import { Utensils, WashingMachine, ShowerHead, Shirt, FileText, House } from 'lucide-react';

export const TYPE_ICON = { Meals: Utensils, Laundry: WashingMachine, Showers: ShowerHead, Clothing: Shirt, Benefits: FileText, Shelter: House };
export function TypeTag({ type }) {
  const Icon = TYPE_ICON[type] || House;
  return <span className="tag"><Icon className="i" aria-hidden="true" />{type}</span>;
}
