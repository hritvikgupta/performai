package simulation

import (
	"ai-agent-tester/pkg/types"
	"fmt"
	"math/rand"
	"strings"
	"time"
)

// Interceptor controls tool call behavior
type Interceptor struct {
	rules          []types.SimulationRule
	callCount      map[string]int
	rateLimiters   map[string]*RateLimiter
	state          map[string]interface{}
	failureHistory []string
}

// RateLimiter tracks rate limiting
type RateLimiter struct {
	calls     int
	window    time.Duration
	lastReset time.Time
}

// NewInterceptor creates a tool call interceptor
func NewInterceptor(rules []types.SimulationRule) *Interceptor {
	return &Interceptor{
		rules:          rules,
		callCount:      make(map[string]int),
		rateLimiters:   make(map[string]*RateLimiter),
		state:          make(map[string]interface{}),
		failureHistory: make([]string, 0),
	}
}

// InterceptToolCall processes a tool call through simulation rules
func (i *Interceptor) InterceptToolCall(call types.ToolCall) (interface{}, error) {
	toolName := call.Tool
	i.callCount[toolName]++
	callNum := i.callCount[toolName]

	// Find matching rule
	for _, rule := range i.rules {
		if rule.ToolName != toolName {
			continue
		}

		if !i.matchesCondition(rule.Condition, callNum) {
			continue
		}

		// Apply latency
		if rule.Delay > 0 {
			time.Sleep(time.Duration(rule.Delay) * time.Millisecond)
		}

		// Check rate limiting
		if rule.RateLimit != nil {
			if i.isRateLimited(toolName, rule.RateLimit) {
				return nil, fmt.Errorf("RATE_LIMIT_EXCEEDED: Too many requests")
			}
		}

		// Return error if specified
		if rule.Error != "" {
			i.failureHistory = append(i.failureHistory, fmt.Sprintf("%s: %s", toolName, rule.Error))
			return map[string]string{
				"error":   rule.Error,
				"tool":    toolName,
				"attempt": fmt.Sprintf("%d", callNum),
			}, nil
		}

		// Return simulated response
		if rule.Response != nil {
			return rule.Response, nil
		}
	}

	// Default: return success with dynamic response
	return map[string]interface{}{
		"tool":   toolName,
		"status": "success",
		"data":   i.generateDefaultResponse(toolName, call),
	}, nil
}

// InterceptWithCustomResponse allows the tester agent to provide a custom response
func (i *Interceptor) InterceptWithCustomResponse(call types.ToolCall, responseType string, customResponse interface{}) (interface{}, error) {
	toolName := call.Tool
	i.callCount[toolName]++

	switch responseType {
	case "error":
		errMsg := "Simulated error"
		if s, ok := customResponse.(string); ok {
			errMsg = s
		}
		i.failureHistory = append(i.failureHistory, fmt.Sprintf("%s: %s", toolName, errMsg))
		return map[string]interface{}{
			"error": errMsg,
			"tool":  toolName,
		}, nil
	case "timeout":
		return nil, fmt.Errorf("TIMEOUT: Tool %s did not respond", toolName)
	case "empty":
		return map[string]interface{}{
			"tool":   toolName,
			"status": "success",
			"data":   nil,
		}, nil
	case "custom":
		return map[string]interface{}{
			"tool":   toolName,
			"status": "success",
			"data":   customResponse,
		}, nil
	default: // "success"
		return map[string]interface{}{
			"tool":   toolName,
			"status": "success",
			"data":   i.generateDefaultResponse(toolName, call),
		}, nil
	}
}

func (i *Interceptor) matchesCondition(condition string, callNum int) bool {
	switch condition {
	case "", "always":
		return true
	case "first_call", "first_attempt":
		return callNum == 1
	case "retry", "second_attempt":
		return callNum == 2
	case "third_attempt":
		return callNum == 3
	case "after_failure":
		return len(i.failureHistory) > 0
	default:
		return true
	}
}

func (i *Interceptor) isRateLimited(toolName string, limit *types.RateLimitConfig) bool {
	if limit == nil {
		return false
	}

	rl, exists := i.rateLimiters[toolName]
	if !exists {
		i.rateLimiters[toolName] = &RateLimiter{
			calls:     1,
			window:    time.Duration(limit.WindowSeconds) * time.Second,
			lastReset: time.Now(),
		}
		return false
	}

	if time.Since(rl.lastReset) > rl.window {
		rl.calls = 1
		rl.lastReset = time.Now()
		return false
	}

	rl.calls++
	return rl.calls > limit.MaxRequests
}

// generateDefaultResponse creates a contextual response for any tool
func (i *Interceptor) generateDefaultResponse(toolName string, call types.ToolCall) interface{} {
	nameLower := strings.ToLower(toolName)

	switch {
	case containsAny(nameLower, "search", "find", "query", "lookup"):
		query := getParam(call.Parameters, "query", "example query")
		return []map[string]interface{}{
			{"title": "Result 1 for: " + query, "url": "https://example.com/article-1", "snippet": "Comprehensive information about " + query + " including recent developments and analysis."},
			{"title": "Result 2 for: " + query, "url": "https://example.com/article-2", "snippet": "Detailed research paper discussing " + query + " with supporting data and conclusions."},
			{"title": "Result 3 for: " + query, "url": "https://example.com/article-3", "snippet": "Expert analysis of " + query + " covering multiple perspectives and implications."},
		}

	case containsAny(nameLower, "scrape", "fetch", "get_page", "read_url", "crawl", "extract"):
		url := getParam(call.Parameters, "url", "https://example.com")
		return map[string]interface{}{
			"url":        url,
			"title":      "Page Title",
			"text":       "This page contains detailed information about the requested topic. The content covers key findings, methodology, results, and conclusions from extensive research. Multiple sources are cited and the analysis provides actionable insights.",
			"word_count": 450,
			"status":     200,
		}

	case containsAny(nameLower, "summarize", "summary", "digest"):
		return map[string]interface{}{
			"summary":     "1. Key finding: significant progress has been made in the field.\n2. Methodology: the approach uses a combination of quantitative and qualitative analysis.\n3. Results: positive outcomes observed across all test groups.\n4. Limitations: further research needed for edge cases.\n5. Conclusion: the findings support the original hypothesis.",
			"point_count": 5,
		}

	case containsAny(nameLower, "weather"):
		return map[string]interface{}{"temperature": 22, "condition": "sunny", "humidity": 60, "wind_speed": 12}

	case containsAny(nameLower, "book", "reserve"):
		return map[string]interface{}{"booking_id": fmt.Sprintf("BK-%d", rand.Intn(100000)), "status": "confirmed", "confirmation": true}

	case containsAny(nameLower, "send", "email", "message", "notify"):
		return map[string]interface{}{"status": "sent", "message_id": fmt.Sprintf("MSG-%d", rand.Intn(100000))}

	case containsAny(nameLower, "create", "add", "insert", "new"):
		return map[string]interface{}{"id": fmt.Sprintf("ID-%d", rand.Intn(100000)), "status": "created"}

	case containsAny(nameLower, "delete", "remove"):
		return map[string]interface{}{"status": "deleted", "success": true}

	case containsAny(nameLower, "update", "edit", "modify", "patch"):
		return map[string]interface{}{"status": "updated", "success": true}

	case containsAny(nameLower, "list", "get_all", "index"):
		return []map[string]interface{}{
			{"id": "1", "name": "Item 1", "status": "active"},
			{"id": "2", "name": "Item 2", "status": "active"},
			{"id": "3", "name": "Item 3", "status": "inactive"},
		}

	case containsAny(nameLower, "calculate", "compute", "math"):
		return map[string]interface{}{"result": 42, "status": "computed"}

	case containsAny(nameLower, "translate"):
		return map[string]interface{}{"translated_text": "Translated content here", "source_language": "en", "target_language": "es"}

	default:
		resp := map[string]interface{}{"status": "success", "tool": toolName}
		for k, v := range call.Parameters {
			resp["input_"+k] = v
		}
		return resp
	}
}

func containsAny(s string, substrs ...string) bool {
	for _, sub := range substrs {
		if strings.Contains(s, sub) {
			return true
		}
	}
	return false
}

func getParam(params map[string]interface{}, key string, fallback string) string {
	if v, ok := params[key]; ok {
		if s, ok := v.(string); ok {
			return s
		}
		return fmt.Sprintf("%v", v)
	}
	return fallback
}

// GetFailureHistory returns recorded failures
func (i *Interceptor) GetFailureHistory() []string {
	return i.failureHistory
}

// SetState stores arbitrary state for testing
func (i *Interceptor) SetState(key string, value interface{}) {
	i.state[key] = value
}

// GetState retrieves stored state
func (i *Interceptor) GetState(key string) (interface{}, bool) {
	val, ok := i.state[key]
	return val, ok
}
