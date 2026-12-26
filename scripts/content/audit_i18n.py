"""Fails when a user-visible field is missing a language."""
import json, re, sys

# A cited paper keeps the title the journal published; it is not ours to translate.
NOT_TRANSLATED = re.compile(r'\.sources\[\d+\]\.title$')

LOCALISED = {'title','name','front','back','stem','text','explanation','prompt','evidence','summary','body','label','question','answer'}
AR = re.compile(r'[\u0600-\u06FF]')

def check(node, path, problems):
    if isinstance(node, dict):
        for key, value in node.items():
            here = f'{path}.{key}'
            if key in LOCALISED and not NOT_TRANSLATED.search(here):
                if isinstance(value, dict):
                    for lang in ('en','ar'):
                        if not str(value.get(lang) or '').strip():
                            problems.append((here, f'empty-{lang}', ''))
                elif isinstance(value, str):
                    lang = 'ar' if AR.search(value) else 'en'
                    problems.append((here, f'bare-{lang}-string', value[:70]))
                else:
                    problems.append((here, 'wrong-type', type(value).__name__))
            else:
                check(value, here, problems)
    elif isinstance(node, list):
        for i, item in enumerate(node):
            check(item, f'{path}[{i}]', problems)

def check_case_shape(data, path, problems):
    """A case step with no correct option, or two, is a dead end for a reader."""
    for case in data.get('cases', []):
        for step in case.get('steps', []):
            correct = [o for o in step.get('options', []) if o.get('correct')]
            if len(correct) != 1:
                problems.append((f"{path}:{case['id']}.{step['id']}", 'correct-options=' + str(len(correct)), ''))


def main(paths):
    total = 0
    for path in paths:
        data = json.load(open(path, encoding='utf-8'))
        problems = []
        check(data, path.split('/')[-1], problems)
        if path.endswith('cases.json'):
            check_case_shape(data, path.split('/')[-1], problems)
        total += len(problems)
        if problems:
            print(f'{path}: {len(problems)}')
            for p in problems:
                print('  ', p[0], '|', p[1], '|', p[2])
    if total:
        print(f'FAIL: {total} user-visible fields are missing a language')
        return 1
    print('ok: every user-visible field has both languages')
    return 0

if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
