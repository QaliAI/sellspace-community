// The address the CRM shows for implementation support. Set VITE_SUPPORT_EMAIL to
// show it; nothing is shown when it is empty or not a valid address.
const contactEmail = (import.meta.env.VITE_SUPPORT_EMAIL as string | undefined)?.trim() ?? ''

export const operationsContact = /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(contactEmail) ? contactEmail : ''

// Where the source code and documentation live. A fork can point this at its own copy.
const repository = (import.meta.env.VITE_PUBLIC_REPOSITORY_URL as string | undefined)?.trim() ?? ''
export const sourceRepositoryUrl = /^https?:\/\/\S+$/.test(repository) ? repository : 'https://github.com/QaliAI/sellspace-community'
