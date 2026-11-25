import { readFileSync } from 'node:fs'

export const config = readFileSync('config.json', 'utf8')
export const apiUrl = process.env.API_URL
export const encoded = `${__dirname}:${Buffer.from('x').toString('base64')}`
