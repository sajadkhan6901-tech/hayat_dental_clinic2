export const staffAccessRoles = [
  { value: 'dentist', label: 'Dentist' },
  { value: 'dental_assistant', label: 'Nurse' },
  { value: 'inventory_manager', label: 'Delivery person' },
] as const

export type StaffAccessRole = typeof staffAccessRoles[number]['value']

export function staffRoleLabel(role: string) {
  return staffAccessRoles.find(option => option.value === role)?.label || role.replace(/_/g, ' ')
}
