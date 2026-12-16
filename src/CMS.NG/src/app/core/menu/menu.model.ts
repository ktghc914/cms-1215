/** GET /api/menu/mine: one group of the signed-in user's menu (already filtered by the API). */
export interface MyMenuGroup {
  menuGroupId: string;
  labelZh: string;
  labelEn: string;
  icon: string | null;
  items: MyMenuItem[];
}

/** One item of the signed-in user's menu; every item is a link. */
export interface MyMenuItem {
  menuItemId: string;
  labelZh: string;
  labelEn: string;
  icon: string | null;
  route: string;
}

/** Menu labels always render bilingually, `中文 English` (sidebar, breadcrumb and the menu admin pages). */
export function zhEnLabel(node: { labelZh: string; labelEn: string }): string {
  return `${node.labelZh} ${node.labelEn}`;
}
