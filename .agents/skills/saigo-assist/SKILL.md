---
name: saigo-assist
description: 최애의 관리자에서 거울 던전 어시스트의 화면 공유, OCR·장면 인식 워커, ONNX와 Tesseract 정적 파일 문제를 다룰 때 사용한다.
---

# 인식 단계별로 확인하기

문제가 화면 공유 전인지, 워커 부팅 중인지, 인식 결과를 적용할 때인지 구분한다. `features/assist/hooks/useAssistCapture.ts`와 호출 화면에서 시작해 실제로 실패한 워커만 따라간다.

1. 새 체크아웃에서는 `npm run build:assist-worker`와 `npm run build:assist-ocr`를 실행한다. `npm run dev`만으로는 Git에서 제외된 파일이 생기지 않는다. `scripts/vision/build-assist.mjs`에서 entryPoints와 복사 대상을 대조한다.
2. `features/assist/lib/model-assets.ts`에서 호스트에 따른 주소를 본다. localhost와 127.0.0.1은 로컬 모델을 쓴다. 배포 사이트의 워커와 JS 모듈은 동일 출처에 남고 모델·WASM·언어 데이터는 버전이 붙은 Storage 주소를 사용한다. 터널 주소에서도 이 차이를 고려한다.
3. 모델·런타임 데이터의 버전과 `.github/workflows/deploy-build.yml`의 제외 목록을 함께 확인한다. 로드 실패를 가리려고 CSP를 넓히거나 버전을 임의로 고치지 않는다. 업로드는 별도 외부 변경이다.
4. `npm test -- tests/features/assist tests/scripts/vision`를 돌린다. 동작이 바뀌면 공유 취소·중지 후 재시작, 한영일 인식, 늦게 도착한 이전 세션 응답을 확인한다. 사용자가 제공하지 않은 화면이나 실제 세션을 녹화하지 않는다.
