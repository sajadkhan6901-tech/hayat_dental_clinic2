import {Role} from './types'

export type WorkspaceSection='patients'|'appointments'|'invoices'|'staff'|'inventory'|'treatments'|'reports'|'settings'

const accessByRole:Record<Role,WorkspaceSection[]> = {
 super_admin:['patients','appointments','invoices','staff','inventory','treatments','reports','settings'],
 clinic_admin:['patients','appointments','invoices','staff','inventory','treatments','reports','settings'],
 receptionist:['patients','appointments','invoices','staff','treatments','reports'],
 dentist:['patients','appointments','staff','treatments'],
 dental_assistant:['patients','appointments','staff','treatments'],
 accountant:['patients','invoices','reports'],
 inventory_manager:['inventory'],
 patient:[],
}

export function canAccessWorkspaceSection(role:Role|null,section:WorkspaceSection){
 return role!==null&&accessByRole[role].includes(section)
}
