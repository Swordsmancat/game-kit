"""Read-only selection over a single snapshot. The adapter supplies vector comparisons."""
from dataclasses import dataclass
import json
import math
from pathlib import Path

import numpy as np


class Diagnostic(ValueError):
    def __init__(self, code, path, expected):
        self.code, self.path, self.expected = code, path, expected
        super().__init__(f'{code} at {path}: expected {expected}')


def require(condition, path, expected, code='INVALID'):
    if not condition:
        raise Diagnostic(code, path, expected)


def load(path):
    return loads(path.read_text(encoding='utf-8-sig'))


def loads(text):
    def unique(pairs):
        result = {}
        for key, value in pairs:
            require(key not in result, f'$.{key}', 'unique property')
            result[key] = value
        return result

    def number(text):
        value = float(text)
        require(math.isfinite(value), '$', 'finite JSON number')
        return value

    return json.loads(text, object_pairs_hook=unique, parse_float=number, parse_constant=number)


HERE = Path(__file__).resolve().parent
CONTRACT = load(HERE.parent / 'selection/contract.json')
DOMAINS = {name: CONTRACT['domains'][name] for name in ('probe/v1', 'pixel-b/v1')}


def typed(value, kind):
    if kind == 'number':
        return type(value) is int or (type(value) is float and math.isfinite(value))
    return type(value) is {'string': str, 'boolean': bool}[kind]


@dataclass(frozen=True)
class Rule:
    domain: str
    kind: str
    root: tuple


def bind(data, max_nodes=None):
    limits = CONTRACT['limits']
    remaining = limits['nodes'] if max_nodes is None else max_nodes
    require(type(remaining) is int and 0 < remaining <= limits['nodes'], 'maxNodes',
            f"integer from 1 to {limits['nodes']}")
    require(type(data) is dict and data.keys() == {'version', 'domain', 'kind', 'where'},
            '$', 'exactly version, domain, kind, where')
    version = data['version']
    require(typed(version, 'number') and version == CONTRACT['version'], '$.version',
            str(CONTRACT['version']), 'VERSION')
    domain, kind = data['domain'], data['kind']
    require(type(domain) is str and domain in DOMAINS, '$.domain', ', '.join(DOMAINS), 'UNSUPPORTED')
    kinds = DOMAINS[domain]
    require(type(kind) is str, '$.kind', 'string')
    require(kind in kinds, '$.kind', ', '.join(kinds), 'UNSUPPORTED')
    facts = kinds[kind]['facts']

    def visit(node, path, depth):
        nonlocal remaining
        remaining -= 1
        require(remaining >= 0 and depth <= limits['depth'], path, f'within {limits}', 'BUDGET')
        require(type(node) is dict and len(node) == 1, path, 'one expression')
        op, args = next(iter(node.items()))
        path += '.' + str(op)
        if op in ('all', 'any'):
            require(type(args) is list and args, path, 'nonempty array')
            require(len(args) <= remaining, path, 'within node budget', 'BUDGET')
            return op, tuple(visit(child, f'{path}[{i}]', depth + 1) for i, child in enumerate(args))
        if op == 'not':
            return op, visit(args, path, depth + 1)
        if op == 'some':
            require(type(args) is list and len(args) == 2, path, '[relation, expression]')
            require(type(args[0]) is str, path+'[0]', 'string')
            raise Diagnostic('UNSUPPORTED', path+'[0]', 'no relations supported')
        require(op == 'test', path, 'test, all, any or not (no relations)', 'UNSUPPORTED')
        require(type(args) is list and len(args) == 3, path, '[fact, comparison, value]')
        field, comparison, value = args
        require(type(field) is str, path+'[0]', 'string')
        require(field in facts, path+'[0]', ', '.join(facts), 'UNSUPPORTED')
        fact_type = facts[field]
        comparisons = CONTRACT['types'][fact_type]
        require(comparison in comparisons, path+'[1]', ', '.join(comparisons), 'UNSUPPORTED')
        require(typed(value, fact_type), path+'[2]', fact_type)
        return op, tuple(args)

    return Rule(domain, kind, visit(data['where'], '$.where', 1))


@dataclass(frozen=True, eq=False)
class Selection:
    view: object
    yes: np.ndarray
    unknown: np.ndarray

    def complete(self, current):
        require(current is self.view, 'view', self.view.name, 'STALE')
        require(not self.unknown.any(), 'selection', 'no unknown candidates', 'INCOMPLETE')
        return self.yes


def evaluate(rule, view):
    require((rule.domain, rule.kind) == (view.domain, view.kind), 'view',
            f'{rule.domain}/{rule.kind}', 'UNSUPPORTED')

    # False < unknown < true. Mutate only fresh internal comparison buffers.
    def reduce(node):
        op, args = node
        if op == 'test':
            match, missing = view.compare(*args)
            result = match.astype(np.uint8)
            result *= 2
            if missing is not None:
                result[missing] = 1
        elif op == 'not':
            result = reduce(args)
            np.subtract(2, result, out=result)
        else:
            combine = np.minimum if op == 'all' else np.maximum
            children = iter(args)
            result = reduce(next(children))
            for child in children:
                combine(result, reduce(child), out=result)
        return result

    result = reduce(rule.root)
    result[~view.scope] = 0
    yes, unknown = result == 2, result == 1
    yes.flags.writeable = unknown.flags.writeable = False
    return Selection(view, yes, unknown)


class Probe:
    domain, kind, name = 'probe/v1', 'item', 'probe'

    def __init__(self, items, scope=None):
        facts = DOMAINS[self.domain][self.kind]['facts']
        self.scope = np.ones(len(items), bool)
        if scope is not None:
            require(type(scope) is list and all(type(i) is int and 0 <= i < len(items) for i in scope),
                    'scope', 'array of item indices')
            self.scope.fill(False)
            self.scope[scope] = True
        for i, item in enumerate(items):
            require(type(item) is dict and item.keys() <= facts.keys(), f'items[{i}]', ', '.join(facts))
            for key, value in item.items():
                require(typed(value, facts[key]), f'items[{i}].{key}', facts[key])
        self.columns = {key: (np.array([item.get(key, 0) for item in items]),
                              np.array([key not in item for item in items], bool)) for key in facts}

    def compare(self, field, op, value):
        column, missing = self.columns[field]
        return (column > value if op == 'gt' else column == value), missing
