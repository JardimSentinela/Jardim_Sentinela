"""Valida a API real, isolamento e controles usando o jar já compilado."""
import json
from pathlib import Path
import subprocess
import tempfile
import time
import urllib.request
import urllib.error

ROOT = Path(__file__).resolve().parents[1]
JAR = ROOT / 'api-jardim-sentinela/target/api-jardim-sentinela-0.0.1-SNAPSHOT.jar'

def request(base, path, body=None, post=False):
    data = json.dumps(body).encode() if body is not None else b'' if post else None
    req = urllib.request.Request(base + path, data=data, headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=3) as response:
            raw = response.read().decode()
            return response.status, json.loads(raw) if raw.startswith(('{', '[')) else raw
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        return e.code, json.loads(raw) if raw.startswith(('{', '[')) else raw

with tempfile.TemporaryFile() as log:
    processos = []
    try:
        for porta, perfis in [(18080, 'simulacao'), (18081, 'simulacao,demonstracao')]:
            proc = subprocess.Popen(['java', '-jar', str(JAR), f'--server.port={porta}',
                f'--spring.profiles.active={perfis}', f'--spring.datasource.url=jdbc:h2:mem:isolamento{porta}',
                '--spring.h2.console.enabled=false'], stdout=log, stderr=log)
            processos.append(proc)
            base = f'http://127.0.0.1:{porta}'
            for _ in range(100):
                try:
                    if request(base, '/teste')[0] == 200: break
                except (OSError, urllib.error.URLError): pass
                time.sleep(.2)
            else: raise AssertionError('API não iniciou')
            if porta == 18080:
                assert request(base, '/api/demo/status')[0] == 404
                assert request(base, '/api/demo/iniciar', {'roteiro': 'COMPARAR_ESTADOS'})[0] == 404
                print('PASS: perfil desligado não expõe leitura nem controle da demonstração')
                proc.terminate(); proc.wait(timeout=10)
                continue
            assert request(base, '/api/leituras', {'idJardim': 'J01', 'idSensor': 'S-real', 'nivelAgua': 7,
                'bateria': 80, 'estado': 'NORMAL'})[0] == 201
            reais = request(base, '/api/leituras')[1]
            vazio_status, vazio = request(base, '/api/demo/jardins/J01')
            assert vazio_status == 404 and vazio['erro'] == 'JARDIM_NAO_ENCONTRADO', vazio
            assert request(base, '/api/demo/iniciar', {'roteiro': 'INVALIDO'})[0] == 400
            assert request(base, '/api/demo/iniciar', {'roteiro': 'COMPARAR_ESTADOS'})[0] == 200
            assert request(base, '/api/demo/iniciar', {'roteiro': 'COMPARAR_ESTADOS'})[0] == 409
            jardins = request(base, '/api/demo/jardins')[1]
            assert [j['estado'] for j in jardins] == ['NORMAL', 'ENCHENDO', 'TRANSBORDANDO', 'ALAGADO']
            assert request(base, '/api/jardins/J01')[1]['nivelCm'] == 7
            assert request(base, '/api/demo/jardins/J01')[1]['nivelCm'] == 12
            print('PASS: quatro estados no backend, separados de J01 real')
            assert request(base, '/api/demo/pausar', post=True)[1]['situacao'] == 'PAUSADO'
            antes = request(base, '/api/demo/jardins/J01/leituras')[1]
            time.sleep(5.2)
            assert request(base, '/api/demo/jardins/J01/leituras')[1] == antes
            assert request(base, '/api/demo/continuar', post=True)[1]['situacao'] == 'RODANDO'
            assert request(base, '/api/demo/reiniciar', post=True)[1]['tempoSegundos'] == 0
            assert len(request(base, '/api/demo/jardins/J01/leituras')[1]) == 1
            assert request(base, '/api/demo/encerrar', post=True)[1]['situacao'] == 'PARADO'
            assert request(base, '/api/demo/jardins')[1] == []
            fim_status, fim = request(base, '/api/demo/jardins/J01')
            assert fim_status == 404 and fim['erro'] == 'JARDIM_NAO_ENCONTRADO', fim
            assert request(base, '/api/demo/jardins/J01/leituras')[0] == 404
            assert request(base, '/api/leituras')[1] == reais
            print('PASS: pausa, retomada, reset e encerramento preservam exatamente as leituras reais')
            assert request(base, '/api/demo/iniciar', {'roteiro': 'EVOLUCAO_CHUVA'})[1]['duracaoSegundos'] == 180
            print('PASS: roteiro de evolução disponível')
    except Exception:
        log.seek(0)
        print(log.read().decode(errors='replace')[-4500:])
        raise
    finally:
        for proc in processos:
            if proc.poll() is None:
                proc.terminate()
                try: proc.wait(timeout=10)
                except subprocess.TimeoutExpired: proc.kill(); proc.wait()
