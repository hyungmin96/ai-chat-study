---
id: 2dc61990-a3d2-4272-8f4b-e11e1319f918
---
# Longest Continuous Subarray With Absolute Diff Less Than or Equal to Limit

<!-- q:184 -->
<!-- a:184 -->
원래 URL: https://leetcode.com/problems/longest-continuous-subarray-with-absolute-diff-less-than-or-equal-to-limit/description/

- 알고리즘: 자료구조

### 윈도우의 min/max 원소들을 deque으로 관리하기

1. deque()을 활용하여, 최소/최댓값을 저장
    - 우선순위큐는 삭제가 어려움
    - deque에서 유지하는 원소들은 가장 늦게 들어왔을 때(i 인덱스)까지의 최소/최댓값
2. 현재 윈도우에 속한 원소들과 i번째 원소를 비교하면서 최소/최댓값 관리
    - minq: nums[i] 값이 minq의 가장 최신값보다 작을경우 pop()하여 기존 원소 삭제
        - i번째값보다 크면서 왼쪽(오래된)에 위치한 원소일 경우 후보로 쓰일 수 없음
        - [3, 2, 1] 으로 입력된 경우, “3”과 “2” 원소 삭제
        - [1,2,3]의 경우 윈도우가 줄어들면서 “2”와 “3”이 최솟값이 될 수 있기때문에 남기기
    - maxq도 위와 동일한 방법으로 원소 관리

### limit을 초과했을 때, 어떤 원소를 어떻게 삭제해야할까

1. maxq[-1] - minq[-1] > limit인 경우, 현재 윈도우의 크기를 줄여야 함

2. <u>**윈도우를 줄이면서 삭제될 원소 nums[left]가 각 덱이 갖고있는 오래된 값이면 삭제**</u>
    - if minq[0] == nums[left]: minq.popleft()
3. minq를 기준으로, 최솟값을 추적하는 과정에서 nums[i]가 덱에 있는 값보다 큰 경우
    - minq[-1]보다 작으면서 최근에 들어온 nums[i]가 존재하는 이상 덱 안에 있는
    후보숫자는 활용될 수 없으므로 삭제
    - 덱에는 가장 작으면서 최신값들만 존재하므로, 윈도우가 줄어들때 해당 값이
    덱에 존재하는 후보 원소일 경우 삭제해도 중간값 누락을 신경쓰지 않아도 됨
