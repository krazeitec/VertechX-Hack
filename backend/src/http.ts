import express from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { transaction, secret } from '../db.ts';
import { hasSupabaseAuth, supabaseAdmin } from './supabase.ts';
import type pg from 'pg';
export const api = express.Router(), jwtKey = secret('JWT_KEY');
export function fail(status: number, message: string): never { throw Object.assign(new Error(message), { status }); }
export type User = {
    id: number;
    name: string;
    role: string;
    session: number;
};
export function route(method: 'get' | 'post', path: string, roles: string[], fn: (c: pg.PoolClient, r: express.Request, u: User) => Promise<unknown>) {
    api[method](path, async (r, s, next) => {
        try {
            let authUserId: string | null = null;
            let claims: jwt.JwtPayload | null = null;
            if (roles.length) {
                const token = (r.headers.authorization || '').replace(/^Bearer /, '');
                if (!token)
                    fail(401, 'Please sign in');
                if (hasSupabaseAuth && supabaseAdmin) {
                    const { data, error } = await supabaseAdmin.auth.getUser(token);
                    if (error || !data.user)
                        fail(401, 'Please sign in');
                    authUserId = data.user.id;
                }
                else {
                    try {
                        claims = jwt.verify(token, jwtKey, { algorithms: ['HS256'] }) as jwt.JwtPayload;
                    }
                    catch {
                        fail(401, 'Please sign in');
                    }
                }
            }
            const result = await transaction(async (c) => {
                let u: User;
                if (roles.length) {
                    if (authUserId) {
                        u = (await c.query('select id,name,role,session from users where auth_id=$1', [authUserId])).rows[0];
                        if (!u)
                            fail(401, 'Session expired');
                    }
                    else {
                        u = (await c.query('select id,name,role,session from users where id=$1', [claims!.sub])).rows[0];
                        if (!u || u.session !== claims!.session)
                            fail(401, 'Session expired');
                    }
                    if (!roles.includes(u.role))
                        fail(403, 'Access denied');
                }
                else
                    u = {} as User;
                return fn(c, r, u);
            });
            s.json(result);
        }
        catch (e) {
            next(e);
        }
    });
}
export const all = ['admin', 'setter', 'trustee', 'centre', 'investigator', 'invigilator'], admin = ['admin'];
export const positive = z.number().int().positive();
