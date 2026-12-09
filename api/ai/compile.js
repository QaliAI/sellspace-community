const { PayloadTooLargeError, readLimitedBody } = require('../../server/httpBody')

module.exports = async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST')
    response.status(405).json({ error: 'Method not allowed' })
    return
  }

  try {
    const body = await readLimitedBody(request, 8000)
    const data = JSON.parse(body || '{}')
    const prompt = data.prompt?.trim()

    if (!prompt) {
      response.status(400).json({
        error: 'Bad Request',
        message: 'A natural language query "prompt" is required for dynamic AI schema compiling.',
      })
      return
    }

    const normPrompt = prompt.toLowerCase()
    let actionType = 'UNKNOWN'
    let mutationDetails = {}
    let explanation = ''

    // 1. Check for dynamic custom field creation intents
    if (normPrompt.includes('custom field') || normPrompt.includes('add field') || normPrompt.includes('create field')) {
      actionType = 'CREATE_FIELD'
      
      // Attempt to extract field name from prompt, e.g. "Create custom field 'LinkedIn Profile'"
      let fieldName = 'Custom Notes'
      const matches = prompt.match(/['"]([^'"]+)['"]/)
      if (matches && matches[1]) {
        fieldName = matches[1]
      } else {
        const words = prompt.split(' ')
        const fieldIdx = words.findIndex(w => w.toLowerCase() === 'field')
        if (fieldIdx !== -1 && words[fieldIdx + 1]) {
          fieldName = words.slice(fieldIdx + 1).join(' ').replace(/[?.,!]/g, '')
        }
      }

      const keyName = fieldName.toLowerCase().replace(/[^a-z0-9]/g, ' ').trim().replace(/\s+/g, ' ').split(' ').map((w, i) => i === 0 ? w : w.charAt(0).toUpperCase() + w.slice(1)).join('')

      mutationDetails = {
        fieldName,
        keyName,
        type: normPrompt.includes('url') || normPrompt.includes('link') ? 'url' : normPrompt.includes('number') ? 'number' : 'text',
        objectType: normPrompt.includes('location') ? 'Location' : 'Lead',
      }

      explanation = `Add a new dynamic **${mutationDetails.type}** field named **"${fieldName}"** (metadata identifier: \`${keyName}\`) to the **${mutationDetails.objectType}** database schema. It will immediately render in details panels.`
    } 
    // 2. Check for automation campaigns creation intents
    else if (normPrompt.includes('automation') || normPrompt.includes('campaign') || normPrompt.includes('nurture') || normPrompt.includes('sequence')) {
      actionType = 'CREATE_AUTOMATION'
      
      let name = 'Inquiry Follow-up Sequence'
      let trigger = 'Inbound Lead (All Types)'
      let actions = ['Send Email Follow-up', 'Notify Community Manager']

      if (normPrompt.includes('virtual office') || normPrompt.includes('vo')) {
        name = '7-Day Virtual Office Nurture'
        trigger = 'New Virtual Office Inquiry'
        actions = ['Send Digital Mailbox benefits guide', 'Offer contiguous day-office passes', 'SMS phone-answering upgrades']
      } else if (normPrompt.includes('objection') || normPrompt.includes('price')) {
        name = 'Objection Recovery Flow'
        trigger = 'Lead Objection Captured'
        actions = ['Draft custom concession offering', 'Queue CM checking checkin call (Day 3)']
      } else if (normPrompt.includes('review') || normPrompt.includes('move')) {
        name = 'Post-MoveIn Review Request'
        trigger = 'Lead Moved In'
        actions = ['Wait 14 days', 'Analyze check-in logs', 'Send customized Google Review invite email']
      }

      mutationDetails = {
        name,
        trigger,
        actions,
      }

      explanation = `Compile and deploy a new WMS campaign workflow named **"${name}"**, triggered upon **"${trigger}"**. It will run **${actions.length} automated steps**: ${actions.map(a => `\`${a}\``).join(' ➔ ')}.`
    }
    // 3. Check for location goals updates intents
    else if (normPrompt.includes('goal') || normPrompt.includes('add goal')) {
      actionType = 'UPDATE_LOCATION_GOAL'
      
      let goalText = 'Increase Lead Velocity'
      const matches = prompt.match(/['"]([^'"]+)['"]/)
      if (matches && matches[1]) {
        goalText = matches[1]
      } else {
        // Fallback clean extraction
        goalText = prompt.replace(/(add goal|create goal|goal|to)/gi, '').trim()
      }

      mutationDetails = {
        goal: goalText,
      }

      explanation = `Update current workspace profile records to append **"${goalText}"** to your active location Goals list.`
    }
    // 4. Check for FAQs addition intents
    else if (normPrompt.includes('faq') || normPrompt.includes('add faq') || normPrompt.includes('question')) {
      actionType = 'CREATE_FAQ'
      
      let question = 'How do I book a meeting room?'
      let answer = 'Book directly through your member portal or WMS client schedule.'

      const qMatches = prompt.match(/q:\s*([^?]+)/i)
      const aMatches = prompt.match(/a:\s*(.+)/i)

      if (qMatches && qMatches[1]) question = qMatches[1].trim() + '?'
      if (aMatches && aMatches[1]) answer = aMatches[1].trim()

      mutationDetails = {
        question,
        answer,
      }

      explanation = `Append a new Knowledge base item to your active location FAQ SOPs database:\n**Q**: *${question}*\n**A**: *${answer}*`
    }
    // 4.5. Check for branding configuration intents
    else if (normPrompt.includes('brand') || normPrompt.includes('branding') || normPrompt.includes('theme') || normPrompt.includes('color') || normPrompt.includes('logo')) {
      actionType = 'SET_BRANDING'
      
      let color = 'green'
      if (normPrompt.includes('blue')) color = 'blue'
      else if (normPrompt.includes('indigo') || normPrompt.includes('purple')) color = 'indigo'
      else if (normPrompt.includes('orange')) color = 'orange'
      else if (normPrompt.includes('charcoal') || normPrompt.includes('grey') || normPrompt.includes('gray')) color = 'charcoal'
      else if (normPrompt.includes('rose') || normPrompt.includes('pink') || normPrompt.includes('red')) color = 'rose'
      
      let name = ''
      const nameMatches = prompt.match(/name\s*(?:it|to|is)?\s*['"]([^'"]+)['"]/i)
      if (nameMatches && nameMatches[1]) {
        name = nameMatches[1]
      }

      let logo = ''
      const logoMatches = prompt.match(/(?:logo|image)\s*(?:to|is)?\s*['"]([^'"]+)['"]/i)
      if (logoMatches && logoMatches[1]) {
        logo = logoMatches[1]
      }

      mutationDetails = {
        color,
        name: name || undefined,
        logo: logo || undefined
      }

      explanation = `Re-brand your CRM SellSpace AI workspace:\n` +
        `• Set primary theme accent to **${color.toUpperCase()}**\n` +
        (name ? `• Re-name workspace sidebar console to **"${name}"**\n` : '') +
        (logo ? `• Synchronize custom white-labeled brand logo url: \`${logo}\`` : '')
    }
    // 5. Default generic query response fallback
    else {
      explanation = `Analyze database for query: "${prompt}". No structural schema edits matched.`
    }

    response.status(200).json({
      status: 'preview',
      persisted: false,
      actionType,
      mutationDetails,
      explanation,
      meta: {
        compiledAt: new Date().toISOString(),
        modelUsed: 'local-rules-preview',
        externalModelCalled: false,
      },
    })
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      response.status(413).json({ error: 'Payload too large', message: 'The prompt exceeds the allowed size.' })
      return
    }
    response.status(400).json({
      error: 'Bad Request',
      message: 'The rules preview could not parse that request.',
    })
  }
}
