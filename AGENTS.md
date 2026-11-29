# Repository Guide for Droid

## Project Overview
TypeScript/Node.js 기반 핵심 서비스 저장소입니다. 안정성과 엄격한 타입 안정성을 최우선으로 합니다.

## Commands
Droid는 작업 중 및 완료 시 다음 명령어를 사용해야 합니다:
- 의존성 설치: `pnpm install`
- 단위 테스트 실행: `pnpm test`
- 단일 테스트 실행: `pnpm test -- path/to/file.test.ts`
- 타입 검사: `pnpm typecheck`
- 린트 검사: `pnpm lint`

## Coding Conventions
- 모든 비즈니스 로직은 순수 함수(Pure function) 형태로 분리합니다.
- 기존 스택으로 해결 가능한 경우 외부 패키지를 새로 추가하지 않습니다.
- Any 타입을 사용하지 않으며, Null/Undefined 체크를 명시적으로 수행합니다.

## Verification Gate (필수 검증)
작업을 완료("Work finished")라고 선언하기 전에 반드시 다음 명령어를 순서대로 실행하고 검증하십시오:
1. `pnpm typecheck`
2. `pnpm lint`
3. `pnpm test`