/** Who runs this site. Comes from the environment, so that the source code holds no personal data. */
export const operator = () => ({
	name: process.env.OPERATOR_NAME?.trim() ?? '',
	address: (process.env.OPERATOR_ADDRESS ?? '')
		.split(/\\n|\n|\|/)
		.map((x) => x.trim())
		.filter(Boolean),
	email: process.env.OPERATOR_EMAIL?.trim() ?? '',
	/** The company whose server this runs on, if any. It has to be named in the privacy notice. */
	hosting: process.env.HOSTING_PROVIDER?.trim() ?? '',
	source: /^https:\/\//.test(process.env.SOURCE_URL ?? '') ? process.env.SOURCE_URL! : ''
});
