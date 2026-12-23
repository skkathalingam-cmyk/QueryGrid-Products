const { randomUUID } = require('node:crypto')
const { getDocbases, createServerClient } = require('./server-api.cjs')

function loginApiPlugin() {
  const clients = new Map()
  return {
    name: 'querygrid-local-login',
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const route = request.url?.split('?')[0]
        const syncMatch = /^\/api\/licenses\/(?:([^/]+)\/)?sync$/.exec(route || '')
        const isCrud = !syncMatch && /^\/api\/(users|groups|licenses)(\/[^/]+)?$/.test(route || '')
        const isConsole = route === '/api/console'
        if (!['/api/docbases', '/api/login', '/api/directory', '/api/session', '/api/logout'].includes(route) && !isCrud && !isConsole && !syncMatch) return next()
        response.setHeader('Content-Type', isConsole ? 'text/plain; charset=utf-8' : 'application/json')
        response.setHeader('Cache-Control', 'no-store')
        try {
          if (request.headers.origin && request.headers.origin !== `http://${request.headers.host}`) {
            response.statusCode = 403
            return response.end(JSON.stringify({ error: 'Cross-origin access is not allowed.' }))
          }
          if (route === '/api/docbases' && request.method === 'GET') {
            return response.end(JSON.stringify(await getDocbases()))
          }
          const readRoute = ['/api/directory', '/api/session'].includes(route) || (isCrud && request.method === 'GET')
          const mutatingCrud = isCrud && ['POST', 'PUT', 'DELETE'].includes(request.method)
          if (!readRoute && !mutatingCrud && request.method !== 'POST') {
            response.statusCode = 405
            return response.end(JSON.stringify({ error: 'Method not allowed.' }))
          }
          for (const [id, client] of clients) {
            if (Date.now() - client.accessed > 1800000) clients.delete(id)
          }
          const cookie = request.headers.cookie?.split(';').map(value => value.trim())
            .find(value => value.startsWith('qg_admin_client='))?.split('=')[1]
          let client = clients.get(cookie)
          if (!client) {
            if (clients.size >= 128) throw new Error('Too many local sessions. Please try again later.')
            const id = randomUUID()
            client = { api: createServerClient(), accessed: Date.now() }
            clients.set(id, client)
            response.setHeader('Set-Cookie', `qg_admin_client=${id}; HttpOnly; SameSite=Strict; Path=/`)
          }
          client.accessed = Date.now()
          if (route === '/api/logout') {
            await client.api.logout()
            return response.end(JSON.stringify({ success: true }))
          }
          if (route === '/api/directory' && request.method === 'GET') {
            return response.end(JSON.stringify(await client.api.getDirectory()))
          }
          if (route === '/api/session' && request.method === 'GET') {
            return response.end(JSON.stringify(await client.api.checkSession()))
          }
          if (syncMatch) {
            const objectId = syncMatch[1] ? decodeURIComponent(syncMatch[1]) : null
            return response.end(JSON.stringify(await client.api.syncLicenses(objectId)))
          }
          if (isConsole) {
            let command = ''
            for await (const chunk of request) {
              command += chunk
              if (command.length > 16384) throw new Error('Command exceeds 16384 characters.')
            }
            return response.end(await client.api.executeCommand(command))
          }
          if (isCrud) {
            const [, resource, objectId] = route.match(/^\/api\/(users|groups|licenses)(?:\/([^/]+))?$/)
            let data
            if (request.method === 'POST' || request.method === 'PUT') {
              let body = ''
              for await (const chunk of request) {
                body += chunk
                if (body.length > 16384) throw new Error('CRUD request is too large.')
              }
              data = JSON.parse(body)
            }
            const result = await client.api.crud({ resource, method: request.method, objectId, data })
            response.statusCode = result.status
            return response.end(result.data == null ? '' : JSON.stringify(result.data))
          }
          let body = ''
          for await (const chunk of request) {
            body += chunk
            if (body.length > 16384) throw new Error('Login request is too large.')
          }
          return response.end(JSON.stringify(await client.api.login(JSON.parse(body))))
        } catch (error) {
          if (isConsole && error.code === 'SESSION_EXPIRED') {
            response.statusCode = 401
            response.setHeader('X-Session-Error', error.code)
            return response.end(error.message)
          }
          response.statusCode = 400
          response.end(JSON.stringify({ error: error instanceof SyntaxError ? 'Invalid login request.' : error.message, code: error.code }))
        }
      })
    },
  }
}

module.exports = { loginApiPlugin }