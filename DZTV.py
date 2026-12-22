"""Relais local DZTV. Lancer avec Python 3, fermer avec Ctrl+C."""
import ipaddress, socket, re, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urljoin, urlsplit, quote, unquote
from urllib.request import build_opener, HTTPRedirectHandler, Request

SITE = 'https://azoznso.github.io'
HOST = '127.0.0.1:17891'
PREFIX = 'http://' + HOST + '/stream/'

def check(url):
    u = urlsplit(url)
    if u.scheme not in ('http','https') or not u.hostname or u.username:
        raise ValueError()
    for entry in socket.getaddrinfo(u.hostname, u.port or 80):
        if not ipaddress.ip_address(entry[4][0]).is_global:
            raise ValueError()
    return url

class Redirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return super().redirect_request(req,fp,code,msg,headers,check(newurl))

def playlist(data, base):
    def link(s):
        return PREFIX + quote(urljoin(base,s),safe='')
    lines=[]
    for line in data.decode('utf-8-sig').splitlines():
        line=line.strip()
        if line.startswith('#'):
            line=re.sub(r'URI="([^"]+)"',lambda m:'URI="'+link(m[1])+'"',line)
        elif line:
            line=link(line)
        lines.append(line)
    return ('\n'.join(lines)+'\n').encode()

class Relay(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def allowed(self):
        return self.headers.get('Host')==HOST and self.headers.get('Origin')==SITE
    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin',SITE)
        self.send_header('Access-Control-Allow-Private-Network','true')
        self.send_header('Access-Control-Allow-Headers','range')
        self.send_header('Access-Control-Allow-Methods','GET, OPTIONS')
        self.send_header('Access-Control-Expose-Headers','X-Source, Content-Range')
        self.send_header('Cache-Control','no-store')
        super().end_headers()
    def do_OPTIONS(self):
        self.send_response(204 if self.allowed() else 403)
        self.end_headers()
    def do_GET(self):
        if not self.allowed(): return self.send_error(403)
        if self.path=='/ping':
            self.send_response(204)
            return self.end_headers()
        if not self.path.startswith('/stream/'): return self.send_error(404)
        sent=False
        try:
            url=check(unquote(self.path[8:]))
            headers={'User-Agent':'VLC/3.0.21'}
            if 'Range' in self.headers: headers['Range']=self.headers['Range']
            with build_opener(Redirect()).open(Request(url,headers=headers),timeout=25) as r:
                mime=r.headers.get_content_type()
                manifest=urlsplit(r.url).path.lower().endswith('.m3u8') or 'mpegurl' in mime
                data=None
                if manifest:
                    data=r.read(16777217)
                    if len(data)>16777216: raise ValueError()
                    if b'#EXT-X-' in data: data=playlist(data,r.url)
                self.send_response(r.status)
                self.send_header('Content-Type',mime)
                self.send_header('X-Source',quote(r.url,safe=''))
                if data is not None: self.send_header('Content-Length',str(len(data)))
                else:
                    for key in ('Content-Length','Content-Range','Accept-Ranges'):
                        if key in r.headers:self.send_header(key,r.headers[key])
                self.end_headers()
                sent=True
                if data is not None:return self.wfile.write(data)
                while True:
                    chunk=r.read1(65536)
                    if not chunk:break
                    self.wfile.write(chunk)
        except Exception:
            if not sent:self.send_error(502)

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',17891),Relay) as server:
        print('DZTV actif. Gardez cette fenêtre ouverte. Ctrl+C pour arrêter.')
        webbrowser.open(SITE+'/DZTV/?relay=1')
        try:server.serve_forever()
        except KeyboardInterrupt:pass
