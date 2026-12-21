// Roda depois do build: gera robots.txt, o código de instalação do painel e o .zip da Hostinger.
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { loadEnv } from 'vite'

const site = loadEnv('production', process.cwd()).VITE_SITE_URL
writeFileSync('dist/robots.txt', `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/admin.php\n\nSitemap: ${site}/sitemap.xml\n`)

// O código é guardado fora do git e reaproveitado entre builds.
const codeFile = '.setup-code'
if (!existsSync(codeFile)) writeFileSync(codeFile, randomBytes(6).toString('hex').toUpperCase())
const code = readFileSync(codeFile, 'utf8').trim()
writeFileSync('dist/api/setup-code.php', `<?php return '${code}';\n`)

const zip = 'darte-hostinger.zip'
rmSync(zip, { force: true })
// O tar do Windows (bsdtar) gera .zip com caminhos compatíveis com Linux.
const tar = process.platform === 'win32' ? `${process.env.SystemRoot}\\System32\\tar.exe` : 'bsdtar'
execFileSync(tar, ['-a', '-cf', `../${zip}`, '.'], { cwd: 'dist' })

console.log(`\nPacote pronto: ${zip}  (domínio: ${site})`)
console.log(`Código de instalação do painel: ${code}\n`)
