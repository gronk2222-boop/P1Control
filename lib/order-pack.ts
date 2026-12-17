export const expenseKinds={
 expense_material:'Алюминий и материалы',expense_paint:'Покраска',
 expense_production:'Переработка у подрядчика',expense_glass:'Стекло'
} as const;
export const packKinds={contract:'Договор',contract_appendix:'Спецификация к договору',client_act:'Акт выполненных работ',client_invoice:'Счёт клиенту',...expenseKinds} as const;
export function missingPack(present:Iterable<string>){
 const found=new Set(present);
 return Object.entries(packKinds).filter(([kind])=>kind!=='expense_production'&&!found.has(kind)).map(([,label])=>label);
}
export type ExpenseConfirmation={kopecks:number;by:string;at:string;receiptId?:string};
