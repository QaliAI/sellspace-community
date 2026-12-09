function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    let body = ''
    request.on('data', (chunk) => {
      body += chunk
    })
    request.on('end', () => resolve(body))
    request.on('error', reject)
  })
}

// In-memory seed database backup for live operations
const defaultWorkflows = [
  { id: 'aut-1', name: 'Speed-to-Lead Response', trigger: 'Inbound Lead (All Types)', actions: ['Send Instant SMS', 'Send Calendar Booking Link', 'Notify Staff on Slack'], status: 'Active', runsCount: 42 },
  { id: 'aut-2', name: 'Tour Reminder & Prep', trigger: 'Tour Scheduled', actions: ['Send parking & directions morning-of', 'Remind CM to stage Office 301'], status: 'Active', runsCount: 28 },
  { id: 'aut-3', name: 'Post-Tour Outcome Follow-up', trigger: 'Tour Completed', actions: ['AI Draft Proposal Draft', 'Create follow-up task (Day 1, 3, 7)'], status: 'Active', runsCount: 15 },
  { id: 'aut-4', name: 'Virtual Office Downgrade Rescue', trigger: 'Notice of Cancellation Received', actions: ['Suggest Virtual Office address retention continuity plan'], status: 'Paused', runsCount: 6 },
]

module.exports = async function handler(request, response) {
  const method = request.method

  if (method === 'GET') {
    response.status(200).json({
      status: 'preview',
      persisted: false,
      simulated: true,
      message: 'These workflow names are examples. They are not active campaigns and no messages are sent.',
      workflows: defaultWorkflows,
    })
    return
  }

  if (method === 'POST') {
    try {
      const body = await readRequestBody(request)
      const data = JSON.parse(body || '{}')

      const name = data.name?.trim()
      const trigger = data.trigger?.trim()
      const actions = Array.isArray(data.actions) ? data.actions : []

      if (!name || !trigger || actions.length === 0) {
        response.status(400).json({
          error: 'Bad Request',
          message: 'Automation name, trigger rule, and at least one action step are required parameters.',
        })
        return
      }

      const newAutomation = {
        id: `aut-api-${Date.now()}`,
        name,
        trigger,
        actions,
        status: 'Active',
        runsCount: 0,
      }

      response.status(501).json({
        status: 'not_persisted',
        persisted: false,
        simulated: false,
        message: 'This endpoint does not activate automations. Nothing was scheduled or sent.',
        automation: {
          id: newAutomation.id,
          name: newAutomation.name,
          persisted: false,
        },
      })
    } catch (err) {
      response.status(500).json({
        error: 'Server Error',
        message: 'Failed to compile new workflow record.',
        details: err.message,
      })
    }
    return
  }

  if (method === 'PATCH') {
    try {
      const body = await readRequestBody(request)
      const data = JSON.parse(body || '{}')

      const id = data.id
      const status = data.status

      if (!id || !status) {
        response.status(400).json({
          error: 'Bad Request',
          message: 'Patch request requires automation ID and target status parameters.',
        })
        return
      }

      response.status(501).json({
        status: 'not_persisted',
        persisted: false,
        message: 'Automation status was not changed. This endpoint does not store campaigns.',
        id,
      })
    } catch (err) {
      response.status(500).json({
        error: 'Server Error',
        message: 'Failed to update workflow state.',
        details: err.message,
      })
    }
    return
  }

  response.setHeader('Allow', 'GET, POST, PATCH')
  response.status(405).json({ error: `Method ${method} not allowed` })
}
