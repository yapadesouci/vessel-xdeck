import { execSync } from 'child_process'
import { mkdirSync, rmSync, existsSync } from 'fs'

if (!existsSync('dist')) mkdirSync('dist')
if (existsSync('dist/vessel-xdeck.zip')) rmSync('dist/vessel-xdeck.zip')

execSync('zip -r dist/vessel-xdeck.zip manifest.json apps/xdeck/ -x "*.DS_Store" -x "*/tests/*"', { stdio: 'inherit' })
console.log('Built dist/vessel-xdeck.zip')
