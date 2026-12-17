import type {Role} from './model.ts';

export const requestableWorkRoles=['logistician','deputy','manager','lawyer','marketing','engineer','accountant','production','installer'] as const satisfies readonly Role[];
export const assignableWorkRoles=[...requestableWorkRoles,'customer','partner'] as const satisfies readonly Role[];
export const staffRoleRequesters=requestableWorkRoles;
export type RequestableWorkRole=typeof requestableWorkRoles[number];
export function isRequestableWorkRole(value:unknown):value is RequestableWorkRole {
 return requestableWorkRoles.some(role=>role===value);
}
export function canRequestWorkRole(currentRole:unknown){
 return staffRoleRequesters.some(role=>role===currentRole);
}

export function workAccessRole<R extends string>(role:R):R|'director' {
 return role==='deputy'?'director':role;
}

export function hasBillingAccess(role:string){
 return ['marketing','lawyer','director','manager','accountant','production','installer','partner'].includes(role);
}
