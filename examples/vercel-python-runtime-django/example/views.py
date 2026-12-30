from datetime import datetime

from django.http import HttpResponse

from upstash_redis import Redis

redis = Redis.from_env()

STYLE = '''
:root { color-scheme: light dark; }
body { margin: 0; font: 16px/1.5 system-ui, sans-serif; background: light-dark(#fafafa, #0a0a0a); }
main { max-width: 640px; margin: 0 auto; padding: 64px 24px; }
h1 { margin: 0; font-size: 24px; }
p { color: light-dark(#525252, #a3a3a3); }
'''

def index(request):
    count = redis.incr('counter')
    html = f'''
    <!DOCTYPE html>
    <html lang="en">
        <head>
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <title>Django and Upstash Redis</title>
            <style>{ STYLE }</style>
        </head>
        <body>
            <main>
                <h1>Counter: { count }</h1>
                <p>Every page load runs <code>INCR counter</code> on Upstash Redis from a Django view.</p>
            </main>
        </body>
    </html>
    '''
    return HttpResponse(html.strip())
