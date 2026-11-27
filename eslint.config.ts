import mainConfig from '@dataport/eslint-config-geodev'
import nodeConfig from '@dataport/eslint-config-geodev/node'
import vueTsConfig from '@dataport/eslint-config-geodev/typescript-vue'
import vueConfig from '@dataport/eslint-config-geodev/vue'
import tsParser from '@typescript-eslint/parser'
import { globalIgnores, defineConfig } from 'eslint/config'

export default defineConfig([
	globalIgnores(['**/dist/**']),

	{
		files: ['**/*.js', '**/*.ts'],
		extends: [mainConfig, nodeConfig],
	},
	{
		files: ['**/*.vue'],
		extends: [vueConfig],
	},
	{
		files: ['**/*.ts'],
		extends: [vueTsConfig],
		languageOptions: {
			parser: tsParser,
			parserOptions: {
				ecmaVersion: 'latest',
				sourceType: 'module',
			},
		},
	},
])
